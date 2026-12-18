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
    /** 마을 살림(v4.8) — 대통령·선거·건설·도로. */
    public long townVault;
    public String presidentName = "";
    public String policyLabel = "";
    public int term;
    public float nextElection;
    public int housesBuilt;
    public int roadsBuilt;
    public int roadsTotal;
    public long builderIncome;
    public long welfareTotal;
    public int depositDayBps;
    public int loanDayBps;
    public final List<String> builderNames = new ArrayList<>();
    public final List<String> voteLines = new ArrayList<>();
    public final List<String> orderLines = new ArrayList<>();
    public int parkVisits;
    public long parkRevenue;
    public float happiness;
    public int workCount;
    public int playCount;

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
        Map<String, Object> town = MiniJson.asObject(m.get("town"));
        w.townVault = MiniJson.l(town.get("vault"), 0L);
        w.presidentName = MiniJson.str(town.get("presidentName"), "");
        w.policyLabel = MiniJson.str(town.get("policyLabel"), "");
        w.term = MiniJson.i(town.get("term"), 0);
        w.nextElection = MiniJson.f(town.get("nextElection"), 0f);
        w.housesBuilt = MiniJson.i(town.get("housesBuilt"), 0);
        w.roadsBuilt = MiniJson.i(town.get("roadsBuilt"), 0);
        w.builderIncome = MiniJson.l(town.get("builderIncome"), 0L);
        w.welfareTotal = MiniJson.l(town.get("welfare"), 0L);
        w.depositDayBps = MiniJson.i(town.get("depositDayBps"), 0);
        w.loanDayBps = MiniJson.i(town.get("loanDayBps"), 0);
        List<Object> roads = MiniJson.asArray(town.get("roads"));
        w.roadsTotal = roads.size();
        int opened = 0;
        for (Object o : roads) if (MiniJson.f(MiniJson.asObject(o).get("built"), 0f) >= 1f) opened++;
        w.roadsBuilt = opened;
        for (Object o : MiniJson.asArray(town.get("builders"))) {
            int id = MiniJson.i(o, -1);
            for (WorldPet p : w.pets) if (p.id == id) w.builderNames.add(p.name);
        }
        for (Object o : MiniJson.asArray(town.get("votes"))) {
            Map<String, Object> v = MiniJson.asObject(o);
            w.voteLines.add(MiniJson.str(v.get("name"), "") + "(" + MiniJson.str(v.get("policyLabel"), "") + ") "
                    + MiniJson.i(v.get("votes"), 0) + "표");
        }
        for (Object o : MiniJson.asArray(town.get("orders"))) {
            Map<String, Object> v = MiniJson.asObject(o);
            boolean road = "road".equals(MiniJson.str(v.get("kind"), ""));
            String who = MiniJson.str(v.get("builderName"), "");
            w.orderLines.add((road ? "🛣 " : "🏠 ") + MiniJson.str(v.get("label"), "") + " · "
                    + (road ? "" : MiniJson.str(v.get("clientName"), "") + " 의뢰 · ")
                    + (who.isEmpty() ? "건설 로봇 기다리는 중" : who + " 공사 " + Math.round(MiniJson.f(v.get("progress"), 0f) * 100) + "%"));
        }
        Map<String, Object> park = MiniJson.asObject(m.get("park"));
        w.parkVisits = MiniJson.i(park.get("visits"), 0);
        w.parkRevenue = MiniJson.l(park.get("revenue"), 0L);
        w.happiness = MiniJson.f(m.get("happiness"), 0.5f);
        Map<String, Object> act = MiniJson.asObject(m.get("activity"));
        w.workCount = MiniJson.i(act.get("work"), 0);
        w.playCount = MiniJson.i(act.get("play"), 0);
        return w;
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
        // ---- 마을 살림(v4.8)
        int mins = Math.max(0, Math.round(nextElection / 60f));
        String next = mins >= 60 ? (mins / 60) + "시간 " + (mins % 60) + "분" : mins + "분";
        if (term > 0) {
            out.add("🏛 대통령 " + presidentName + " (제" + term + "대 · 공약 '" + policyLabel + "') · 다음 선거 " + next + " 뒤");
        } else {
            out.add("🏛 아직 대통령이 없어요 · 첫 선거 " + next + " 뒤");
        }
        if (!voteLines.isEmpty()) out.add("🗳 지난 선거: " + android.text.TextUtils.join(" · ", voteLines));
        out.add("🏦 마을 금고 " + WorldPet.won(townVault) + " · 예금 하루 " + (depositDayBps / 100f) + "% · 대출 하루 "
                + (loanDayBps / 100f) + "% · 복지 누계 " + WorldPet.won(welfareTotal));
        out.add("🏗 건설 로봇 " + android.text.TextUtils.join("·", builderNames) + " · 완성한 집 " + housesBuilt + "채 · 도로 "
                + roadsBuilt + "/" + roadsTotal + " 개통 · 건설 수입 " + WorldPet.won(builderIncome));
        for (int k = 0; k < Math.min(6, orderLines.size()); k++) out.add("   " + orderLines.get(k));
        if (orderLines.size() > 6) out.add("   … 공사 의뢰 " + (orderLines.size() - 6) + "건 더");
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
                        || "dividend".equals(d.kind) || "park".equals(d.kind)) {
                    out.add(p.name + "  " + d.line());
                }
            }
        }
        if (out.isEmpty()) out.add("아직 큰 거래가 없어요");
        return out;
    }
}
