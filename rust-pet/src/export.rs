//! 데이터 내보내기(v4.8) — 장부·지갑·경제 기록·마을 살림·두뇌 기록을 CSV 로.
//!
//! 앱 안의 장부는 최근 120줄만 들고 있으므로, 새 거래는 틱마다 `ledger.csv` 에 이어 붙이고
//! 한 시간마다 마을 경제 한 줄을 `economy.csv` 에, 자기개선 결과를 `brain.csv` 에 남긴다.
//! [내보내기]를 누르면 이 파일들과 지금 지갑·마을 상태를 내보내기 폴더에 모아 쓴다 —
//! 엑셀·구글 시트에서 한글이 깨지지 않게 UTF-8 BOM 을 붙인다. 공유 창은 안드로이드가 띄운다.

use std::fs::{self, OpenOptions};
use std::io::{self, Write};
use std::path::Path;

use crate::brain::PetBrain;
use crate::econ;
use crate::states::state;
use crate::town::OrderKind;
use crate::world::World;

pub const LEDGER_FILE: &str = "ledger.csv";
pub const ECONOMY_FILE: &str = "economy.csv";
pub const BRAIN_FILE: &str = "brain.csv";
/// 장부 파일이 이보다 커지면 오래된 앞부분을 덜어 낸다.
pub const LEDGER_MAX_BYTES: u64 = 4 * 1024 * 1024;
/// 경제 기록 간격(초)
pub const ECONOMY_PERIOD: f32 = 3600.0;

const BOM: &str = "\u{feff}";
const LEDGER_HEAD: &str = "번호,기록시각,경과초,종류,로봇,상대,항목,금액,잔고";
const ECONOMY_HEAD: &str = "기록시각,경과시간(시),주민 현금 합,현금 중앙값,예금 합,대출 합,순재산 중앙값,쓸 돈 50만 미만,공장 금고,은행 자본,협동조합 금고,마을 금고,심판,상인,대통령,공약,집 평균 단계,도로 개통,공사 대기,건설 수입 누계,세금 누계,복지 누계,예금 이자 누계,대출 이자 누계,마을 채점 횟수,마을 채점 정답률,행복도";
const BRAIN_HEAD: &str = "기록시각,자기개선 결과";

/// CSV 칸 하나 — 쉼표·따옴표·줄바꿈이 있으면 따옴표로 감싼다.
pub fn cell(s: &str) -> String {
    if s.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", s.replace('"', "\"\""))
    } else {
        s.to_string()
    }
}

/// 지금 한국 시각 "YYYY-MM-DD HH:MM:SS".
pub fn kst_now() -> String {
    let secs = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
        + 9 * 3600;
    kst_format(secs)
}

/// 유닉스 초(+9시간 반영된) → "YYYY-MM-DD HH:MM:SS".
pub fn kst_format(secs: i64) -> String {
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    // 1970-01-01 부터 날짜(그레고리력) — Howard Hinnant 의 civil_from_days.
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };
    format!("{:04}-{:02}-{:02} {:02}:{:02}:{:02}", y, m, d, rem / 3600, (rem % 3600) / 60, rem % 60)
}

fn name(w: &World, i: usize) -> &'static str {
    w.pets.get(i).map(|p| p.name).unwrap_or("?")
}

fn append(path: &Path, head: &str, lines: &[String]) -> io::Result<()> {
    if lines.is_empty() {
        return Ok(());
    }
    let fresh = !path.exists();
    let mut f = OpenOptions::new().create(true).append(true).open(path)?;
    if fresh {
        writeln!(f, "{BOM}{head}")?;
    }
    for l in lines {
        writeln!(f, "{l}")?;
    }
    Ok(())
}

/// 파일이 너무 커지면 머리줄은 두고 뒤쪽 절반만 남긴다.
fn trim(path: &Path, head: &str, max: u64) -> io::Result<()> {
    let Ok(meta) = fs::metadata(path) else { return Ok(()) };
    if meta.len() <= max {
        return Ok(());
    }
    let text = fs::read_to_string(path)?;
    let lines: Vec<&str> = text.lines().skip(1).collect();
    let keep = &lines[lines.len() / 2..];
    let mut out = String::with_capacity(text.len() / 2 + head.len() + 8);
    out.push_str(BOM);
    out.push_str(head);
    out.push('\n');
    for l in keep {
        out.push_str(l);
        out.push('\n');
    }
    fs::write(path, out)
}

/// 새 거래(번호 > `last`)를 장부 파일에 이어 붙인다. 돌려주는 값: 마지막으로 적은 번호.
pub fn append_ledger(dir: &Path, w: &World, last: u64) -> io::Result<u64> {
    let now = kst_now();
    let mut lines = Vec::new();
    let mut top = last;
    for d in w.deals.iter().filter(|d| d.seq > last) {
        lines.push(format!(
            "{},{},{:.0},{},{},{},{},{},{}",
            d.seq,
            now,
            d.clock,
            d.kind.key(),
            cell(name(w, d.who)),
            cell(name(w, d.other)),
            cell(&d.item),
            d.amount,
            d.balance
        ));
        top = top.max(d.seq);
    }
    let path = dir.join(LEDGER_FILE);
    append(&path, LEDGER_HEAD, &lines)?;
    trim(&path, LEDGER_HEAD, LEDGER_MAX_BYTES)?;
    Ok(top)
}

fn median(mut v: Vec<i64>) -> i64 {
    if v.is_empty() {
        return 0;
    }
    v.sort_unstable();
    v[v.len() / 2]
}

/// 지금 마을 경제 한 줄(경제 기록용).
pub fn economy_row(w: &World, brain: Option<&PetBrain>) -> String {
    let vill: Vec<usize> = (0..w.pets.len()).filter(|&i| w.pets[i].role == "villager").collect();
    let cash: Vec<i64> = vill.iter().map(|&i| w.pets[i].wallet.money).collect();
    let net: Vec<i64> = vill.iter().map(|&i| w.net_worth(i)).collect();
    let dep: i64 = vill.iter().map(|&i| w.pets[i].wallet.deposit).sum();
    let loan: i64 = vill.iter().map(|&i| w.pets[i].wallet.loan).sum();
    let poor = vill.iter().filter(|&&i| w.pets[i].wallet.money + w.pets[i].wallet.deposit < econ::POOR_LINE).count();
    let houses = if vill.is_empty() {
        0.0
    } else {
        vill.iter().map(|&i| w.pets[i].wallet.house as f32).sum::<f32>() / vill.len() as f32
    };
    let v = w.vaults();
    let t = &w.town;
    let (heard, acc) = brain.map(|b| b.village_score()).unwrap_or((0, None));
    format!(
        "{},{:.2},{},{},{},{},{},{},{},{},{},{},{},{},{},{},{:.2},{},{},{},{},{},{},{},{},{},{:.3}",
        kst_now(),
        w.clock / 3600.0,
        cash.iter().sum::<i64>(),
        median(cash.clone()),
        dep,
        loan,
        median(net),
        poor,
        v.factory,
        v.bank,
        v.coop,
        t.vault,
        v.referee,
        v.merchant,
        cell(t.president.map(|p| name(w, p)).unwrap_or("")),
        t.policy.label(),
        houses,
        t.roads.iter().filter(|r| r.built >= 1.0).count(),
        t.orders.len(),
        t.builder_income,
        t.tax_total,
        t.welfare_total,
        w.interest_paid_total,
        w.loan_interest_total,
        heard,
        acc.map(|a| format!("{:.3}", a)).unwrap_or_default(),
        w.happiness()
    )
}

pub fn append_economy(dir: &Path, w: &World, brain: Option<&PetBrain>) -> io::Result<()> {
    append(&dir.join(ECONOMY_FILE), ECONOMY_HEAD, &[economy_row(w, brain)])
}

pub fn append_brain(dir: &Path, line: &str) -> io::Result<()> {
    append(&dir.join(BRAIN_FILE), BRAIN_HEAD, &[format!("{},{}", kst_now(), cell(line))])
}

/// 장부 파일의 마지막 거래 번호(앱을 다시 켰을 때 같은 거래를 두 번 적지 않게).
fn last_written_seq(dir: &Path) -> u64 {
    let Ok(text) = fs::read_to_string(dir.join(LEDGER_FILE)) else { return 0 };
    text.lines()
        .rev()
        .find_map(|l| l.split(',').next().and_then(|v| v.trim_start_matches(BOM).parse::<u64>().ok()))
        .unwrap_or(0)
}

/// 틱마다 부른다 — 10초마다 새 거래를 장부 파일에, 한 시간마다 경제 한 줄을 남긴다.
pub fn log_tick(w: &mut World, brain: Option<&PetBrain>) {
    let Some(dir) = w.data_dir().map(|d| d.to_path_buf()) else { return };
    if w.clock < w.next_file_log {
        return;
    }
    w.next_file_log = w.clock + 10.0;
    if w.ledger_written == 0 {
        w.ledger_written = last_written_seq(&dir);
    }
    if let Ok(top) = append_ledger(&dir, w, w.ledger_written) {
        w.ledger_written = top;
    }
    if w.clock >= w.next_econ_log {
        w.next_econ_log = w.clock + ECONOMY_PERIOD;
        let _ = append_economy(&dir, w, brain);
    }
}

/// [내보내기] — 저장 폴더의 기록과 지금 상태를 `out` 에 CSV 로.
pub fn export_world(out: &Path, w: &mut World, brain: Option<&PetBrain>) -> io::Result<Vec<String>> {
    let data = match w.data_dir() {
        Some(d) => d.to_path_buf(),
        None => out.join("data"),
    };
    fs::create_dir_all(&data)?;
    if w.ledger_written == 0 {
        w.ledger_written = last_written_seq(&data);
    }
    let names = write_export(out, &data, w, brain, w.ledger_written)?;
    w.ledger_written = w.deals.last().map(|d| d.seq).unwrap_or(w.ledger_written).max(w.ledger_written);
    Ok(names)
}

/// 지금 로봇별 지갑.
pub fn wallets_csv(w: &World) -> String {
    let mut out = String::from(BOM);
    out.push_str("번호,이름,역할,건설 로봇,대통령,현금,예금,빚,순재산,집 단계,집,차,로봇 부품,모터,타이어,장비,가구 수,알바·공사 횟수,경기,우승,기운,지금 감정,하는 일\n");
    for (i, p) in w.pets.iter().enumerate() {
        let wl = &p.wallet;
        out.push_str(&format!(
            "{},{},{},{},{},{},{},{},{},{},{},{},{},{},{},{},{},{},{},{},{:.2},{},{}\n",
            i,
            cell(p.name),
            cell(p.role),
            if w.town.is_builder(i) { "예" } else { "" },
            if w.town.president == Some(i) { "예" } else { "" },
            wl.money,
            wl.deposit,
            wl.loan,
            w.net_worth(i),
            wl.house,
            cell(wl.house_name()),
            cell(wl.car_name()),
            cell(wl.part_name()),
            cell(wl.motor_name()),
            cell(wl.tire_name()),
            cell(wl.gear_name()),
            wl.furniture_count(),
            wl.jobs,
            wl.races,
            wl.wins,
            p.energy,
            cell(&state(p.state_id as usize).name),
            p.mode.label()
        ));
    }
    out
}

/// 마을 살림 — 요약·선거 결과·공사 의뢰·도로.
pub fn town_csv(w: &World) -> String {
    let t = &w.town;
    let mut out = String::from(BOM);
    out.push_str("구분,항목,값1,값2,값3,값4\n");
    let pres = t.president.map(|p| name(w, p)).unwrap_or("없음");
    out.push_str(&format!("요약,대통령,{},제{}대,{},\n", cell(pres), t.term, t.policy.label()));
    out.push_str(&format!("요약,마을 금고,{},,,\n", t.vault));
    out.push_str(&format!("요약,세금·복지 누계,{},{},,\n", t.tax_total, t.welfare_total));
    out.push_str(&format!("요약,예금·대출 하루 이율(만분율),{},{},,\n", t.policy.deposit_day_bps(), t.policy.loan_day_bps()));
    out.push_str(&format!("요약,완성한 집·개통한 도로,{},{},,\n", t.houses_built, t.roads_built));
    out.push_str(&format!("요약,건설 로봇 수입 누계,{},,,\n", t.builder_income));
    for &b in &t.builders {
        out.push_str(&format!("건설 로봇,{},현금 {},공사 {}회,,\n", cell(name(w, b)), w.pets[b].wallet.money, w.pets[b].wallet.jobs));
    }
    for c in &t.last_vote {
        out.push_str(&format!("지난 선거,{},{},{}표,,\n", cell(name(w, c.who)), c.policy.label(), c.votes));
    }
    for o in &t.orders {
        let (what, label) = match o.kind {
            OrderKind::House { level } => ("집 공사", econ::HOUSE_NAMES[(level.clamp(1, 10) - 1) as usize].to_string()),
            OrderKind::Road { road } => ("도로 공사", t.roads.get(road).map(|r| r.name).unwrap_or("도로").to_string()),
        };
        out.push_str(&format!(
            "공사 의뢰,{},{},{},{:.0}%,{}\n",
            what,
            cell(&label),
            cell(o.client.map(|c| name(w, c)).unwrap_or("마을")),
            o.progress * 100.0,
            o.price
        ));
    }
    for (k, r) in t.roads.iter().enumerate() {
        out.push_str(&format!(
            "도로,{} {},{:.0}m,개통 {:.0}%,통행 {:.0}초,{}\n",
            k,
            cell(r.name),
            r.length(),
            r.built * 100.0,
            r.traffic,
            r.price()
        ));
    }
    out
}

fn copy_or_head(src: &Path, dst: &Path, head: &str) -> io::Result<()> {
    if src.exists() {
        fs::copy(src, dst).map(|_| ())
    } else {
        fs::write(dst, format!("{BOM}{head}\n"))
    }
}

/// 내보내기 — `out` 폴더에 CSV 다섯 개를 쓰고 파일 이름을 돌려준다.
pub fn write_export(out: &Path, data: &Path, w: &World, brain: Option<&PetBrain>, last_seq: u64) -> io::Result<Vec<String>> {
    fs::create_dir_all(out)?;
    // 오래된 내보내기 파일은 지운다(이 폴더는 내보내기 전용).
    if let Ok(rd) = fs::read_dir(out) {
        for e in rd.flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            if n.starts_with("rustpet_") && n.ends_with(".csv") {
                let _ = fs::remove_file(e.path());
            }
        }
    }
    // 아직 파일에 안 적은 거래·지금 경제 한 줄까지 붙여서 내보낸다.
    let _ = append_ledger(data, w, last_seq);
    let stamp = kst_now().replace(['-', ':'], "").replace(' ', "_");
    let names = [
        format!("rustpet_ledger_{stamp}.csv"),
        format!("rustpet_wallets_{stamp}.csv"),
        format!("rustpet_economy_{stamp}.csv"),
        format!("rustpet_town_{stamp}.csv"),
        format!("rustpet_brain_{stamp}.csv"),
    ];
    copy_or_head(&data.join(LEDGER_FILE), &out.join(&names[0]), LEDGER_HEAD)?;
    fs::write(out.join(&names[1]), wallets_csv(w))?;
    copy_or_head(&data.join(ECONOMY_FILE), &out.join(&names[2]), ECONOMY_HEAD)?;
    {
        let mut f = OpenOptions::new().append(true).open(out.join(&names[2]))?;
        writeln!(f, "{}", economy_row(w, brain))?;
    }
    fs::write(out.join(&names[3]), town_csv(w))?;
    copy_or_head(&data.join(BRAIN_FILE), &out.join(&names[4]), BRAIN_HEAD)?;
    if let Some(b) = brain {
        let (heard, acc) = b.village_score();
        let mut f = OpenOptions::new().append(true).open(out.join(&names[4]))?;
        writeln!(
            f,
            "{},{}",
            kst_now(),
            cell(&format!(
                "지금 마을 채점 {}회 · 정답률 {} · 공부 재료 {}개",
                heard,
                acc.map(|a| format!("{:.0}%", a * 100.0)).unwrap_or_else(|| "-".into()),
                b.village_backlog()
            ))
        )?;
    }
    Ok(names.to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dates_and_cells_are_formatted() {
        assert_eq!(kst_format(0), "1970-01-01 00:00:00");
        assert_eq!(kst_format(1_766_102_400 + 9 * 3600), "2025-12-19 09:00:00");
        assert_eq!(cell("가,나"), "\"가,나\"");
        assert_eq!(cell("그냥"), "그냥");
        assert_eq!(cell("따옴\"표"), "\"따옴\"\"표\"");
    }

    #[test]
    fn export_writes_five_csv_files_and_keeps_the_ledger_growing() {
        let base = std::env::temp_dir().join(format!("rustpet-export-{}", std::process::id()));
        let data = base.join("data");
        let out = base.join("out");
        fs::create_dir_all(&data).unwrap();
        let mut w = World::new();
        for _ in 0..600 {
            w.tick(1.0);
        }
        assert!(!w.deals.is_empty());
        let last = append_ledger(&data, &w, 0).unwrap();
        assert!(last > 0);
        let again = append_ledger(&data, &w, last).unwrap();
        assert_eq!(again, last, "같은 거래를 두 번 적지 않는다");
        append_economy(&data, &w, None).unwrap();
        append_brain(&data, "자기개선: 변화 없음").unwrap();
        let brain = PetBrain::in_memory();
        let names = write_export(&out, &data, &w, Some(&brain), last).unwrap();
        assert_eq!(names.len(), 5);
        for n in &names {
            let text = fs::read_to_string(out.join(n)).unwrap();
            assert!(text.starts_with(BOM), "{n} 은 BOM 으로 시작");
            assert!(text.lines().count() >= 2, "{n} 에 머리줄 + 내용");
        }
        let wallets = fs::read_to_string(out.join(&names[1])).unwrap();
        assert_eq!(wallets.lines().count(), w.pets.len() + 1);
        fs::remove_dir_all(&base).ok();
    }
}
