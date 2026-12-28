package com.hsh88888.rustpet;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * nativeWorld* 가 돌려준 월드 한 장면 — 로봇 15마리(마을 12 + 심판·상인·은행장) +
 * 최근 교류 로그 + 지금 벌어지는 경기 + 상가·공장·은행·놀이공원 기록.
 */
public final class WorldSnapshot {
    public boolean ok;
    public String error = "";
    public long tick;
    public float clock;
    public int selected;
    public String summary = "";
    public Map<String,Object> city;
    /** 방금 사용자가 시킨 일(차량 튜닝 등)의 결과 한 줄 — 한 번 띄운다(v4.1.4) */
    public String toast = "";
    public final List<WorldPet> pets = new ArrayList<>();
    public final List<String> log = new ArrayList<>();
    public final List<Talk> talk = new ArrayList<>();

    // ---- 경제
    public RaceState race;
    /** 그랑프리(4~8마리 · 자동차 40~50바퀴) — 없으면 null(v4.1.0) */
    public GrandPrixState grand;
    /** 경기 뒤 시상식 — 우승자가 포디움에 오르는 몇 초(v4.1.2) */
    public CeremonyState ceremony;
    public int shopVisits;
    public long shopRevenue;
    public int racesRun;
    public long totalWorth;
    public long factoryVault;
    public long factoryDividends;
    public long factoryMerchant;
    public long factoryProduction;
    public final List<FactoryItem> factoryItems = new ArrayList<>();
    public long bankCapital;
    public long bankDeposits;
    public long bankLoans;
    public int parkVisits;
    public long parkRevenue;
    public float happiness;
    public int workCount;
    public int playCount;

    // ---- v5.5.0 무상교통 · 버스 기사 · 이동왕 · 자산 격차
    public Transit transit = new Transit();
    // ---- v5.8.0 🚀 재사용 로켓 · 로켓 마을(v5.9.8 300마리 · 하루 1억 원 균등 배당 1인당 333,333원 + 나머지 100원)
    public Rocket rocket = new Rocket();

    /** 로켓 발사 상태·수익·균등 배당. */
    public static final class Rocket {
        public String phase = "idle", label = "";
        public float progress, untilIgnition;
        public long launches, dailyRevenue, revenueTotal, each, lastEach, dividendTotal, lastTotal, lastDay = -1;
        public int count = 300, residents = 100;
        public String miraeRole = "재사용 로켓 부스터 재정비 · 배터리 충전 · 부품 연구";
    }
    public float wealthRatioTop10Bot10 = 1f;
    public float wealthRatioMaxMin = 1f;
    public boolean wealthAlert;
    // ---- v5.9.0 지능 시스템 마을 통계
    public float mindAvgIq = 100f;
    public float mindAvgKnown = 10f;
    public float mindOverlap;
    public float mindWealthCorr;
    public int eduLevel;
    // ---- v5.9.6 — 지능·소문·GTP 상세 (json.rs mindStats · selectedMind)
    public long eduInvested;
    public int learnedTotal, rumorTotal, gtpQueue;
    public SelectedMind selectedMind = new SelectedMind();

    /** 선택한 로봇의 6차원 지능 · 아는 말 용량 · 최근 배운 말. */
    public static final class SelectedMind {
        public int iq = 100, known = 10, capacity = 400;
        public final List<MindDim> dims = new ArrayList<>();
        public final List<String> recentLearned = new ArrayList<>();
    }

    public static final class MindDim {
        public String name = "";
        public float cur, talent;
    }

    /** 무상교통 요약 · 버스 기사 4명 · 오늘의 이동·교류왕 · 그린 마일리지 등급. */
    public static final class Transit {
        public boolean free = true;
        public long busRides, trainRides, waived;
        public int todayBus, todayTrain;
        public long driverWages, driverWageToday, kingPaid, kingPaidToday, stampPaid, stampPaidToday;
        public int stampClaims, stampLimit = 20;
        public long stampBonusCap = 10000;
        public String shift = "";
        public boolean nightShift, bus24h;
        // v5.7.0 — 기사 교대 준비 30분(자율주행): 로봇 기사가 없으면 버스가 스스로 돈다(급여 없음).
        public boolean autonomous;
        public long handoverSeconds = 150;
        public int autonomousCount;
        public final List<BusState> buses = new ArrayList<>();
        public long dayCap = 20000, nightCap = 30000;
        public final List<Driver> drivers = new ArrayList<>();
        public final List<King> top = new ArrayList<>();
        public final List<King> last = new ArrayList<>();
        public int gold, silver, bronze, none;
        public long mileageTotal;
    }

    /** 버스 한 대의 기사 — 이름·근무조(주간조/야간조)·오늘 운행 바퀴·급여. */
    public static final class Driver {
        public int bus;
        public String busName = "";
        public String name = "";
        public String shift = "";
        public boolean night, onDuty;
        public int trips, tripsTotal;
        public long wageToday, wageTotal;
        public boolean driving, parked;
    }

    /** v5.7.0 — 버스 한 대의 지금 상태(기사 탑승 여부 · 🤖 자율주행 여부). */
    public static final class BusState {
        public int bus;
        public String name = "";
        public boolean autonomous;
        public String driver = "";
        public int driverId = -1;
        public String shift = "";
        public int trips;
    }

    /** 이동·교류왕 한 줄 (오늘 실시간 Top 10 또는 지난 자정 정산). */
    public static final class King {
        public int rank, id;
        public String name = "";
        public String grade = "";
        public int mileage, total;
        public long prize;
        public boolean crown;
    }

    /** 공장이 만든 물건 한 가지 — 재고·누적 생산·사용. */
    public static final class FactoryItem {
        public String name = "";
        public int stock;
        public int made;
        public int used;
    }

    public static WorldSnapshot parse(String json) {
        WorldSnapshot w = new WorldSnapshot();
        Map<String, Object> m = MiniJson.asObject(MiniJson.parse(json));
        w.ok = MiniJson.bool(m.get("ok"), false);
        w.error = MiniJson.str(m.get("error"), "");
        if (!w.ok) return w;
        w.city = MiniJson.asObject(m.get("city"));
        w.tick = MiniJson.l(m.get("tick"), 0L);
        w.clock = MiniJson.f(m.get("clock"), 0f);
        w.selected = MiniJson.i(m.get("selected"), 0);
        w.summary = MiniJson.str(m.get("summary"), "");
        w.toast = MiniJson.str(m.get("toast"), "");
        for (Object o : MiniJson.asArray(m.get("pets"))) w.pets.add(WorldPet.parse(o));
        for (Object o : MiniJson.asArray(m.get("log"))) {
            Map<String, Object> l = MiniJson.asObject(o);
            w.log.add(MiniJson.str(l.get("text"), ""));
        }
        for (Object o : MiniJson.asArray(m.get("talk"))) w.talk.add(Talk.parse(o));
        Object race = m.get("race");
        w.race = race instanceof Map ? RaceState.parse(race) : null;
        w.grand = GrandPrixState.parse(m.get("grand"));
        w.ceremony = CeremonyState.parse(m.get("ceremony"));
        Map<String, Object> shop = MiniJson.asObject(m.get("shop"));
        w.shopVisits = MiniJson.i(shop.get("visits"), 0);
        w.shopRevenue = MiniJson.l(shop.get("revenue"), 0L);
        w.racesRun = MiniJson.i(m.get("racesRun"), 0);
        w.totalWorth = MiniJson.l(m.get("totalWorth"), 0L);
        Map<String, Object> fac = MiniJson.asObject(m.get("factory"));
        w.factoryVault = MiniJson.l(fac.get("vault"), 0L);
        w.factoryDividends = MiniJson.l(fac.get("dividends"), 0L);
        w.factoryMerchant = MiniJson.l(fac.get("merchant"), 0L);
        w.factoryProduction = MiniJson.l(fac.get("production"), 0L);
        for (Object o : MiniJson.asArray(fac.get("items"))) {
            Map<String, Object> it = MiniJson.asObject(o);
            FactoryItem f = new FactoryItem();
            f.name = MiniJson.str(it.get("name"), "");
            f.stock = MiniJson.i(it.get("stock"), 0);
            f.made = MiniJson.i(it.get("made"), 0);
            f.used = MiniJson.i(it.get("used"), 0);
            w.factoryItems.add(f);
        }
        Map<String, Object> bank = MiniJson.asObject(m.get("bank"));
        w.bankCapital = MiniJson.l(bank.get("capital"), 0L);
        w.bankDeposits = MiniJson.l(bank.get("deposits"), 0L);
        w.bankLoans = MiniJson.l(bank.get("loans"), 0L);
        Map<String, Object> park = MiniJson.asObject(m.get("park"));
        w.parkVisits = MiniJson.i(park.get("visits"), 0);
        w.parkRevenue = MiniJson.l(park.get("revenue"), 0L);
        w.happiness = MiniJson.f(m.get("happiness"), 0.5f);
        Map<String, Object> act = MiniJson.asObject(m.get("activity"));
        w.workCount = MiniJson.i(act.get("work"), 0);
        w.playCount = MiniJson.i(act.get("play"), 0);
        // v5.5.0 — 무상교통·기사·이동왕·자산 격차 (없는 옛 JSON 도 기본값으로 안전)
        Map<String, Object> tr = MiniJson.asObject(m.get("transit"));
        Transit t = w.transit;
        t.free = MiniJson.bool(tr.get("free"), true);
        t.busRides = MiniJson.l(tr.get("busRides"), 0L);
        t.trainRides = MiniJson.l(tr.get("trainRides"), 0L);
        t.waived = MiniJson.l(tr.get("waived"), 0L);
        t.todayBus = MiniJson.i(tr.get("todayBus"), 0);
        t.todayTrain = MiniJson.i(tr.get("todayTrain"), 0);
        t.driverWages = MiniJson.l(tr.get("driverWages"), 0L);
        t.driverWageToday = MiniJson.l(tr.get("driverWageToday"), 0L);
        t.kingPaid = MiniJson.l(tr.get("kingPaid"), 0L);
        t.kingPaidToday = MiniJson.l(tr.get("kingPaidToday"), 0L);
        t.stampPaid = MiniJson.l(tr.get("stampPaid"), 0L);
        t.stampPaidToday = MiniJson.l(tr.get("stampPaidToday"), 0L);
        t.stampClaims = MiniJson.i(tr.get("stampClaims"), 0);
        t.stampLimit = MiniJson.i(tr.get("stampLimit"), 20);
        t.stampBonusCap = MiniJson.l(tr.get("stampBonusCap"), 10000L);
        t.mileageTotal = MiniJson.l(tr.get("mileageTotal"), 0L);
        t.shift = MiniJson.str(tr.get("shift"), "");
        t.nightShift = MiniJson.bool(tr.get("nightShift"), false);
        t.bus24h = MiniJson.bool(tr.get("bus24h"), false);
        t.autonomous = MiniJson.bool(tr.get("autonomous"), false);
        t.handoverSeconds = MiniJson.l(tr.get("handoverSeconds"), 150L);
        t.autonomousCount = MiniJson.i(tr.get("autonomousCount"), 0);
        for (Object o : MiniJson.asArray(tr.get("buses"))) {
            Map<String, Object> b = MiniJson.asObject(o);
            BusState bs = new BusState();
            bs.bus = MiniJson.i(b.get("bus"), 0);
            bs.name = MiniJson.str(b.get("name"), "");
            bs.autonomous = MiniJson.bool(b.get("autonomous"), false);
            bs.driver = MiniJson.str(b.get("driver"), "");
            bs.driverId = MiniJson.i(b.get("driverId"), -1);
            bs.shift = MiniJson.str(b.get("shift"), "");
            bs.trips = MiniJson.i(b.get("trips"), 0);
            t.buses.add(bs);
        }
        t.dayCap = MiniJson.l(tr.get("dayCap"), 20000L);
        t.nightCap = MiniJson.l(tr.get("nightCap"), 30000L);
        Map<String, Object> grades = MiniJson.asObject(tr.get("grades"));
        t.gold = MiniJson.i(grades.get("gold"), 0);
        t.silver = MiniJson.i(grades.get("silver"), 0);
        t.bronze = MiniJson.i(grades.get("bronze"), 0);
        t.none = MiniJson.i(grades.get("none"), 0);
        for (Object o : MiniJson.asArray(tr.get("drivers"))) {
            Map<String, Object> d = MiniJson.asObject(o);
            Driver dr = new Driver();
            dr.bus = MiniJson.i(d.get("bus"), 0);
            dr.busName = MiniJson.str(d.get("busName"), "");
            dr.name = MiniJson.str(d.get("name"), "");
            dr.trips = MiniJson.i(d.get("trips"), 0);
            dr.tripsTotal = MiniJson.i(d.get("tripsTotal"), 0);
            dr.wageToday = MiniJson.l(d.get("wageToday"), 0L);
            dr.wageTotal = MiniJson.l(d.get("wageTotal"), 0L);
            dr.shift = MiniJson.str(d.get("shift"), "");
            dr.night = MiniJson.bool(d.get("night"), false);
            dr.onDuty = MiniJson.bool(d.get("onDuty"), dr.driving);
            dr.driving = MiniJson.bool(d.get("driving"), false);
            dr.parked = MiniJson.bool(d.get("parked"), false);
            t.drivers.add(dr);
        }
        // v5.8.0 — 🚀 로켓 마을(옛 스냅숏 JSON 에 없어도 기본값으로 안전)
        Map<String, Object> rk = MiniJson.asObject(m.get("rocket"));
        Rocket r = w.rocket;
        r.phase = MiniJson.str(rk.get("phase"), "idle");
        r.label = MiniJson.str(rk.get("label"), "");
        r.progress = MiniJson.f(rk.get("progress"), 0f);
        r.untilIgnition = MiniJson.f(rk.get("untilIgnition"), 0f);
        r.launches = MiniJson.l(rk.get("launches"), 0L);
        r.dailyRevenue = MiniJson.l(rk.get("dailyRevenue"), 100000000L);
        r.revenueTotal = MiniJson.l(rk.get("revenueTotal"), 0L);
        r.each = MiniJson.l(rk.get("each"), 333333L);
        r.lastEach = MiniJson.l(rk.get("lastEach"), 0L);
        r.dividendTotal = MiniJson.l(rk.get("dividendTotal"), 0L);
        r.lastTotal = MiniJson.l(rk.get("lastTotal"), 0L);
        r.lastDay = MiniJson.l(rk.get("lastDay"), -1L);
        r.count = MiniJson.i(rk.get("count"), 300);
        r.residents = MiniJson.i(rk.get("residentCount"), 100);
        r.miraeRole = MiniJson.str(rk.get("miraeRole"), r.miraeRole);
        for (Object o : MiniJson.asArray(tr.get("top"))) t.top.add(king(o));
        for (Object o : MiniJson.asArray(tr.get("last"))) t.last.add(king(o));
        w.wealthRatioTop10Bot10 = MiniJson.f(m.get("wealth_ratio_top10_bot10"), 1f);
        w.wealthRatioMaxMin = MiniJson.f(m.get("wealth_ratio_max_min"), 1f);
        w.wealthAlert = MiniJson.bool(m.get("wealth_alert"), false);
        Map<String,Object> ms = MiniJson.asObject(m.get("mindStats"));
        w.mindAvgIq = MiniJson.f(ms.get("avgIq"), 100f);
        w.mindAvgKnown = MiniJson.f(ms.get("avgKnown"), 10f);
        w.mindOverlap = MiniJson.f(ms.get("overlap"), 0f);
        w.mindWealthCorr = MiniJson.f(ms.get("wealthCorr"), 0f);
        w.eduLevel = MiniJson.i(ms.get("eduLevel"), 0);
        w.eduInvested = MiniJson.l(ms.get("eduInvested"), 0L);
        w.learnedTotal = MiniJson.i(ms.get("learned"), 0);
        w.rumorTotal = MiniJson.i(ms.get("rumors"), 0);
        w.gtpQueue = MiniJson.i(ms.get("gtpQueue"), 0);
        Map<String,Object> sm = MiniJson.asObject(m.get("selectedMind"));
        w.selectedMind.iq = MiniJson.i(sm.get("iq"), 100);
        w.selectedMind.known = MiniJson.i(sm.get("known"), 10);
        w.selectedMind.capacity = MiniJson.i(sm.get("capacity"), 400);
        for (Object od : MiniJson.asArray(sm.get("dims"))) {
            Map<String,Object> dd = MiniJson.asObject(od);
            MindDim md = new MindDim();
            md.name = MiniJson.str(dd.get("name"), "");
            md.cur = MiniJson.f(dd.get("cur"), 0f);
            md.talent = MiniJson.f(dd.get("talent"), 0f);
            w.selectedMind.dims.add(md);
        }
        for (Object ot : MiniJson.asArray(sm.get("recentLearned"))) {
            w.selectedMind.recentLearned.add(MiniJson.str(ot, ""));
        }
        return w;
    }

    private static King king(Object o) {
        Map<String, Object> d = MiniJson.asObject(o);
        King k = new King();
        k.rank = MiniJson.i(d.get("rank"), 0);
        k.id = MiniJson.i(d.get("id"), 0);
        k.name = MiniJson.str(d.get("name"), "");
        k.grade = MiniJson.str(d.get("grade"), "");
        k.mileage = MiniJson.i(d.get("mileage"), 0);
        k.total = MiniJson.i(d.get("total"), 0);
        k.prize = MiniJson.l(d.get("prize"), 0L);
        k.crown = MiniJson.bool(d.get("crown"), false);
        return k;
    }

    public static String gradeLabel(String key) {
        if ("gold".equals(key)) return "골드";
        if ("silver".equals(key)) return "실버";
        if ("bronze".equals(key)) return "브론즈";
        return "일반";
    }

    /** 자산 격차 한 줄 — "⚖️ 자산 격차 상위10%/하위10% 1.4× · 최고/최저 2.1×". */
    public String wealthLine() {
        return String.format(java.util.Locale.KOREA, "⚖️ 자산 격차 상위10%%/하위10%% %.1f× · 최고/최저 %.1f×",
                wealthRatioTop10Bot10, wealthRatioMaxMin);
    }

    /** 무상교통·기사·이동왕·등급 요약 줄들 (장부 요약 탭). */
    public List<String> transitRows() {
        List<String> out = new ArrayList<>();
        Transit t = transit;
        out.add("🚌 무상교통 — 버스 0원 · 열차 0원 · 오늘 버스 " + t.todayBus + "회 · 열차 " + t.todayTrain + "회");
        out.add("🚌 누적 버스 " + t.busRides + "회 · 열차 " + t.trainRides + "회 · 면제 운임 " + WorldPet.won(t.waived));
        out.add("🧑‍✈️ 버스 기사 급여 — 오늘 " + WorldPet.won(t.driverWageToday) + " · 누계 " + WorldPet.won(t.driverWages)
                + (t.shift.isEmpty() ? "" : " · 지금 " + t.shift));
        out.add("🌙 야간조 수당 +50% — 주간 " + WorldPet.won(t.dayCap) + " · 야간 " + WorldPet.won(t.nightCap)
                + " · 금고 여력 안에서 지급 · 4대 24시간 대순환");
        long handoverMin = Math.max(1, t.handoverSeconds / 5); // 5초 = 게임 1분
        if (t.autonomous || t.autonomousCount > 0) {
            StringBuilder names = new StringBuilder();
            for (BusState b : t.buses) {
                if (!b.autonomous) continue;
                if (names.length() > 0) names.append(" · ");
                names.append(b.name);
            }
            out.add("   · 🤖 자율주행 중 " + t.autonomousCount + "대 — 로봇 기사 미탑승"
                    + (names.length() > 0 ? " (" + names + ")" : "") + " · 기사 급여 없음");
        } else {
            out.add("   · 🤖 로봇 기사가 없으면 자율주행으로 계속 순환 — 교대 준비 " + handoverMin + "분 · 급여 없음");
        }
        for (Driver d : t.drivers) {
            boolean busAuto = false;
            for (BusState b : t.buses) if (b.bus == d.bus && b.autonomous) busAuto = true;
            boolean outgoing = d.night == t.nightShift;
            String state = busAuto && outgoing ? " · 🤖 자율주행 중 (기사 미탑승)" : d.driving ? " · 운전 중" : " · 휴무";
            out.add("   · [" + (d.shift.isEmpty() ? (d.night ? "야간조" : "주간조") : d.shift) + "] " + d.name
                    + " — " + d.busName + " · 오늘 " + d.trips + "바퀴 · 급여 " + WorldPet.won(d.wageToday)
                    + state);
        }
        out.add("🏅 오늘의 이동·교류왕 — 상금 누계 " + WorldPet.won(t.kingPaid) + " · 오늘 " + WorldPet.won(t.kingPaidToday));
        if (t.top.isEmpty()) {
            out.add("   · 아직 오늘 이동 기록이 없어요");
        } else {
            for (King k : t.top) {
                out.add("   " + k.rank + "위 " + k.name + " · 오늘 " + k.mileage + "마일 · 누적 " + k.total
                        + " · " + gradeLabel(k.grade) + (k.crown ? " 👑" : ""));
            }
        }
        if (!t.last.isEmpty()) {
            King k = t.last.get(0);
            out.add("   · 지난 자정 1위 " + k.name + " (" + k.mileage + "마일 · 상금 " + WorldPet.won(k.prize) + ")");
        }
        out.add("🌿 그린 마일리지 등급 — 골드 " + t.gold + " · 실버 " + t.silver + " · 브론즈 " + t.bronze + " · 일반 " + t.none
                + " (브론즈 5% · 실버 10% · 골드 15% 할인)");
        out.add("🎟 일일 스탬프 릴레이 — 오늘 " + t.stampClaims + "/" + t.stampLimit + "명 · 보너스 "
                + WorldPet.won(t.stampPaidToday) + " (선착순 · 금고 여력 연동)");
        out.add(String.format(java.util.Locale.KOREA,
                "🧠 마을 지능 — 평균 IQ %.0f · 아는 말 평균 %.0f개 · 배움 %d · 소문 %d · GTP 대기 %d · 교육 Lv.%d (누적 %s) · 겹침도 %.2f · 자산-지능 상관 %.2f",
                mindAvgIq, mindAvgKnown, learnedTotal, rumorTotal, gtpQueue, eduLevel,
                WorldPet.won(eduInvested), mindOverlap, mindWealthCorr));
        out.add(wealthLine());
        if (wealthAlert) out.add("⚠️ 자산 격차 10배 초과 · 경제 점검 필요");
        return out;
    }

    public Talk talkOf(int petId) {
        for (Talk t : talk) if (t.involves(petId)) return t;
        return null;
    }

    public WorldPet pet(int index) {
        if (pets.isEmpty()) return null;
        return pets.get(Math.max(0, Math.min(pets.size() - 1, index)));
    }

    public WorldPet byId(int id) {
        for (WorldPet p : pets) if (p.id == id) return p;
        return null;
    }

    public String lastLog() {
        return log.isEmpty() ? "" : log.get(log.size() - 1);
    }

    public List<String> assetTable() {
        return WorldPet.assetTable(pets);
    }

    /** 경제 한 줄 — "경기 6회 · 놀이공원 12회 · 마을 자산 1억 3,360만" */
    public String economyLine() {
        return "경기 " + racesRun + "회 · 놀이공원 " + parkVisits + "회 · 마을 자산 " + WorldPet.won(totalWorth);
    }

    /** 로봇 지갑 탭 — 로봇마다 자산·집·차·부품·지능. */
    public List<String> walletRows() {
        List<WorldPet> sorted = new ArrayList<>(pets);
        sorted.sort((a, b) -> Long.compare(b.worth, a.worth));
        List<String> out = new ArrayList<>();
        for (WorldPet p : sorted) {
            out.add(p.name + "  " + WorldPet.won(p.money)
                    + "  " + p.houseName + "  " + p.carName
                    + "  부품" + p.parts + "  지능" + p.skillLevel
                    + "  " + p.record());
        }
        return out;
    }

    /** 요약 탭 — 마을 전체 흐름. */
    public List<String> summaryRows() {
        List<String> out = new ArrayList<>();
        out.add("🌱 마을 자산 " + WorldPet.won(totalWorth) + " · 행복도 " + Math.round(happiness * 100) + "%");
        out.add("🏭 공장 금고 " + WorldPet.won(factoryVault) + " · 생산 누계 " + WorldPet.won(factoryProduction));
        out.add("🎁 생산 배당 누계 " + WorldPet.won(factoryDividends) + " · 상인 수수료 " + WorldPet.won(factoryMerchant));
        out.add("🏦 은행 자본 " + WorldPet.won(bankCapital) + " · 예금 " + WorldPet.won(bankDeposits)
                + " · 대출 " + WorldPet.won(bankLoans));
        out.add("🛒 상가 방문 " + shopVisits + "회 · 매출 " + WorldPet.won(shopRevenue));
        out.add("🎡 놀이공원 " + parkVisits + "회 · 입장료 " + WorldPet.won(parkRevenue));
        out.add("🏁 경기 " + racesRun + "회 · 일하는 중 " + workCount + " / 노는 중 " + playCount);
        out.addAll(rocketRows());
        out.add("");
        out.addAll(transitRows());
        return out;
    }

    /** v5.8.0 — 🚀 재사용 로켓 발사 상태 · 하루 1억 원 수익 · 300명 완전 균등 배당(v5.9.8) · 미래시 역할 · 교통 · 달빛 정원 마을. */
    public List<String> rocketRows() {
        List<String> out = new ArrayList<>();
        Rocket r = rocket;
        String state;
        switch (r.phase) {
            case "countdown": state = "카운트다운 · T−" + Math.round(r.untilIgnition) + "초"; break;
            case "ignition": state = "점화"; break;
            case "ascent": state = "상승"; break;
            case "space": state = "상공·우주 연결"; break;
            case "descent": state = "하강"; break;
            case "landing": state = "역추진 착륙"; break;
            case "done": state = "착륙 완료"; break;
            default: state = "대기 · 다음 발사까지 " + (Math.round(r.untilIgnition) / 60) + "분 " + (Math.round(r.untilIgnition) % 60) + "초"; break;
        }
        out.add("🚀 재사용 로켓 — " + state + " " + Math.round(r.progress * 100) + "% · 하루 1회 발사·수직 착륙 · 누적 " + r.launches + "회");
        out.add("🚀 로켓 발사 수익 — 오늘 " + WorldPet.won(r.dailyRevenue) + " 원 · 누계 " + WorldPet.won(r.revenueTotal) + " 원");
        out.add("🚀 균등 배당 — " + r.count + "명 전원 완전 동등 · 1인당 오늘 " + WorldPet.won(r.each)
                + " 원 · 지난 배당 " + WorldPet.won(r.lastEach) + " 원 · 누계 " + WorldPet.won(r.dividendTotal) + " 원");
        out.add("👥 자율 주민 " + r.residents + "명 합류(로켓 마을 50 + 금융허브 동쪽 달빛 정원 마을 50) — 총 " + pets.size() + "마리 생활");
        out.add("🛠️ 미래시 연구단지 — " + r.miraeRole);
        out.add("🚉 교통 — 외곽 순환열차 6역(윤슬호역·미래시역·로켓마을역·하늘공항역·금융허브 중앙역·솔빛산역) · 해솔 정상 곤돌라 6대(에코 헥사 콜로니 ↔ 솔빛산 정상) · 자율주행 4차선 버스 · ✈ 하늘공항 여객기 2대(탑승 1인칭)");
        return out;
    }

    /** 큰 거래 탭 — 경기·차·튜닝·배당 중심. */
    public List<String> bigRows() {
        List<String> out = new ArrayList<>();
        if (race != null) out.add(race.line());
        for (WorldPet p : pets) {
            for (WorldPet.Deal d : p.ledger) {
                if (d.amount == 0) continue;
                if ("race".equals(d.kind) || "vehicle".equals(d.kind) || "tune".equals(d.kind)
                        || "dividend".equals(d.kind) || "park".equals(d.kind) || "rocket".equals(d.kind)) {
                    out.add(p.name + "  " + d.line());
                }
            }
        }
        if (out.isEmpty()) out.add("아직 큰 거래가 없어요");
        return out;
    }
}
