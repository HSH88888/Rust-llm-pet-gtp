package com.hsh88888.rustpet;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.content.res.ColorStateList;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Handler;
import android.os.Looper;
import android.view.Choreographer;
import android.text.InputType;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * 화면 위 UI — 예전 pet3d.js 의 HTML HUD 를 **안드로이드 표준 View** 로 다시 만든 것.
 *
 * <p>상단 상태 칩·아이콘 단추, 하단 입력창/말하기/가르치기 바, 자산·장부·로봇 정보·차고 패널,
 * 로봇 이름표와 말풍선을 얹는다. 3D 는 {@link PetGlView} 가 러스트로 그리고, 이 클래스는
 * 러스트가 돌려준 월드 스냅샷을 글자로 보여 주기만 한다.</p>
 *
 * <p>관찰자 모드에서는 UI 를 모두 숨기고, 화면 아무 곳이나 한 번 탭하면 **조용히** 돌아온다
 * (예전의 "화면을 탭하면 UI 가 돌아와요" 알약 안내는 없앴다).</p>
 */
public class PetHud {

    /** 3D 화면(Three.js WebView)과 이어 주는 다리 — 예전 NativePet.nativeGles* 자리. */
    public interface Glue {
        boolean eyeOn();

        int eyePet();

        void setEye(int petIndex);

        boolean inBuilding();

        int enterBuilding(int index);

        void exitBuilding();

        String buildingInfo(int index);

        String overlay();

        void home();
        void haesol();
        void destination(String key);
    }

    public interface Host {
        void onSay(String text);

        void onTeach();

        void onMic();

        void onToggleService();

        void onObserver(boolean on);

        void onSelect(int petId);

        void onExit();

        /** 선택한 로봇의 차를 튜닝한다 — part: 0 차 · 1 모터 · 2 타이어 · 3 로봇 부품. */
        void onTune(int petId, int part);

        /** 효과음 켜기/끄기(v4.2.1). */
        void onSoundToggle();

        /** 🌙 야경 모드 켜기/끄기(v5.9.13) — 금융허브 맨해튼 100동 야경. */
        void onNightToggle();

        /** 새 버전 확인 → 안내 → 내려받아 설치(v4.2.1). */
        void onUpdateCheck();
    }

    private final Activity ctx;
    private final FrameLayout root;
    private Glue glue;

    /** 3D 화면 다리를 꽂는다(MainActivity). */
    public void setGlue(Glue g) {
        this.glue = g;
    }
    private final Host host;
    private final Handler ui = new Handler(Looper.getMainLooper());

    private View topBar;
    /** 안전 여백 — 상태 바·펀치홀(컷아웃)을 피한 위쪽, 제스처 바를 피한 아래쪽(px). */
    private int insetTop;
    private int insetBottom;
    /** 보조 동그라미 줄(🔊 소리 · ⬆️ 업데이트) — 첫 줄 아래에 쌓인다(v4.2.1). */
    private LinearLayout iconRows;
    private LinearLayout iconRowLast;
    private TextView soundBtn;
    private TextView nightBtn;
    private TextView updateBtn;
    private boolean soundOn = true;
    /** 동그라미 한 알 크기(px) — 두 줄이 같은 크기를 쓴다. */
    private int iconSizePx = 0;
    /** 말풍선이 올라갈 수 있는 가장 낮은 y — 상단 두 줄(동그라미 2줄 + 요약) 아래. */
    private int bubbleMinY = 0;
    private LinearLayout bottomBar;
    private LinearLayout chip;
    private TextView chipText;
    private TextView chromeText;
    /** 요약 줄에 마지막으로 넣은 문구 — 전체 화면·실내에서 돌아올 때 다시 보여 준다. */
    private String chromeLine = "";
    private EditText input;
    private TextView micButton;

    private FrameLayout labelsLayer;
    /** 로봇마다 지금 띄울 말풍선 — 이름표는 3D 스프라이트가 그리므로 말풍선만 만든다. */
    private final List<TextView> bubbles = new ArrayList<>();
    /** 로봇마다 지금 띄울 말풍선 글 — 비어 있으면 감춘다. */
    private final List<String> bubbleText = new ArrayList<>();
    /** 글자가 바뀔 때만 재는 말풍선 크기 — 매 프레임 measure 하지 않는다. */
    private final List<int[]> bubbleSize = new ArrayList<>();
    /** 하나라도 띄울 말풍선이 있는가 — 없으면 매 프레임 좌표 계산을 건너뛴다. */
    private boolean anyBubble;
    /** 마지막으로 처리한 overlay 문자열 — 새 문자열이 왔을 때만 split·좌표 갱신. */
    private String lastOverlayLine = "";
    private int[] ovX = new int[0];
    private int[] ovY = new int[0];
    private int lastOverlayW, lastOverlayH;

    /** 전체 화면 — 위·아래 바를 모두 감춘다(다시 누르면 돌아온다). 기본은 꺼짐. */
    private boolean full;
    private TextView fullExit;

    private View panelAsset;
    private View panelLedger;
    private View panelInfo;
    private View panelGarage;
    private View panelTune;
    private TextView tuneBody;
    private TextView tuneMotorBtn;
    private TextView tuneTireBtn;
    private TextView tunePartsBtn;
    private TextView tuneCarBtn;
    private TextView assetBody;
    private TextView ledgerBody;
    private TextView infoBody;
    private TextView garageBody;
    private final List<TextView> ledgerTabs = new ArrayList<>();
    private String ledgerTab = "sum";

    private TextView toast;

    /** 1인칭(로봇 눈높이)일 때만 보이는 바 — 나가기 + 이전/다음 로봇. */
    private View eyeBar;
    private TextView eyeName;

    /** 건물 실내일 때만 보이는 막대 — 이름·주인·단계·시설 + [✕ 건물 나가기] (v2.4.0). */
    private View buildingBar;
    private TextView buildingTitle;
    private TextView buildingSub;
    private TextView buildingDetail;
    private int buildingIndex = -1;

    private WorldSnapshot world;
    private int selected = 0;
    private boolean observer;
    private boolean serviceOn;
    private boolean listening;

    /** 매 프레임(GL 과 같은 화면 주기) 이름표·말풍선을 옮긴다 — 카메라를 돌려도 붙어 따라온다. */
    private final Choreographer.FrameCallback frameSync = new Choreographer.FrameCallback() {
        @Override
        public void doFrame(long frameTimeNanos) {
            positionLabels();
            Choreographer.getInstance().postFrameCallback(this);
        }
    };
    private boolean frameSyncOn;

    public PetHud(Activity activity, FrameLayout root, Host host) {
        this.ctx = activity;
        this.root = root;
        this.host = host;
        build();
    }

    /**
     * 상단 바·하단 바에 시스템 안전 여백을 준다 — S25 전면 카메라 펀치홀(displayCutout)과
     * 상태 바, 제스처 바를 피한다(v4.1.0). 3D 화면은 그대로 화면 끝까지 채운다(여백은 UI 만).
     */
    public void setSafeInsets(int top, int boxBottom) {
        insetTop = Math.max(0, top);
        insetBottom = Math.max(0, boxBottom);
        if (topBar != null) {
            // topBar 는 **세로 묶음**이다 — 여백 한곳에서 칩 줄·보조 동그라미 줄·요약 줄이 함께 내려간다.
            // v4.2.1 — 상태 바·펀치홀에 바짝 붙어 누르기 어렵다는 지적에 위 여백을 6dp → 12dp 로.
            topBar.setPadding(dp(10), insetTop + dp(12), dp(10), 0);
            bubbleMinY = hudBubbleMinY(insetTop, iconSizePx, ctx.getResources().getDisplayMetrics().density);
        }
        placeChrome();
        if (bottomBar != null && bottomBar.getLayoutParams() instanceof FrameLayout.LayoutParams) {
            FrameLayout.LayoutParams blp = (FrameLayout.LayoutParams) bottomBar.getLayoutParams();
            blp.bottomMargin = insetBottom + dp(6);
            bottomBar.setLayoutParams(blp);
        }
    }

    private int dp(float v) {
        return Math.round(v * ctx.getResources().getDisplayMetrics().density);
    }

    // ------------------------------------------------------------ 상단 바 치수 (v4.2.1)
    // 화면 폭별 계산을 순수 함수로 빼 둔다 — 단위 테스트(HudTopBarTest)가 폰 폭 여러 개로
    // "동그라미 6개 + 칩이 화면 안에 들어오는가", "말풍선이 두 줄 아래에서 시작하는가"를 검사한다.

    /** 동그라미 한 알 크기(px) — 34~42dp 사이에서 화면 폭에 맞춰 고른다. */
    static int hudIconSize(int screenWpx, float density) {
        int gap = hudIconGap(screenWpx, density);
        int fit = (screenWpx - Math.round(20 * density) - hudChipMin(density) - gap * 6) / 6;
        int lo = Math.round(34 * density);
        int hi = Math.round(42 * density);
        return Math.max(lo, Math.min(hi, fit));
    }

    /** 동그라미 사이 간격(px). */
    static int hudIconGap(int screenWpx, float density) {
        return Math.max(Math.round(2 * density), Math.round(screenWpx * 0.006f));
    }

    /** 칩(왼쪽 알약)이 가질 수 있는 가장 작은 폭(px) — "러스트 펫 · 33" 이 들어간다. */
    static int hudChipMin(float density) {
        return Math.round(62 * density);
    }

    /** 말풍선이 올라갈 수 있는 가장 낮은 y — 동그라미 두 줄 + 요약 줄 아래. */
    static int hudBubbleMinY(int insetTop, int iconSize, float density) {
        return insetTop + Math.round(12 * density) + iconSize * 2 + Math.round(44 * density);
    }

    private static GradientDrawable pill(int color, float radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(radius);
        return d;
    }

    /** 눌림 물결이 있는 알약 배경(API 26+). 시각 모양·색은 pill() 과 같다. */
    private static Drawable ripplePill(int color, float radius, int ripple) {
        GradientDrawable shape = pill(color, radius);
        GradientDrawable mask = new GradientDrawable();
        mask.setColor(0xFFFFFFFF);
        mask.setCornerRadius(radius);
        return new RippleDrawable(ColorStateList.valueOf(ripple), shape, mask);
    }

    /** 요약 줄을 아이콘 두 줄 바로 아래에 둔다 — 버튼 줄(topBar)과 분리된 root 자식이라
     *  문구가 바뀌어도 상단 버튼 줄은 다시 배치되지 않는다. */
    private void placeChrome() {
        if (chromeText == null || !(chromeText.getLayoutParams() instanceof FrameLayout.LayoutParams)) return;
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) chromeText.getLayoutParams();
        lp.topMargin = insetTop + dp(12) + iconSizePx * 2 + dp(6) + dp(2);
        chromeText.setLayoutParams(lp);
    }

    // ------------------------------------------------------------ 화면 만들기

    private void build() {
        labelsLayer = new FrameLayout(ctx);
        labelsLayer.setClipChildren(false);
        root.addView(labelsLayer, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        // ---- 상단 바 — **세 줄**을 세로로 쌓는다(칩+동그라미 / 보조 동그라미 / 요약).
        //
        // v4.1.0 은 요약 줄(chromeText)을 topBar 밖에 고정 여백으로 얹어 안전 여백이 큰 폰에서
        // 칩·아이콘과 겹쳤다. v4.2.0 에서 세로 LinearLayout 의 둘째 줄로 옮겨 겹침을 없앴고,
        // v4.2.1 은 그 사이에 **보조 동그라미 줄**(🔊 소리 · ⬆️ 업데이트)을 넣는다 — 세로로
        // 쌓는 이상 두 줄이 요약 줄과 겹치는 일은 구조적으로 있을 수 없다.
        LinearLayout topWrap = new LinearLayout(ctx);
        topWrap.setOrientation(LinearLayout.VERTICAL);
        topWrap.setPadding(dp(10), dp(12), dp(10), 0);   // 안전 여백을 받기 전 기본값

        LinearLayout top = new LinearLayout(ctx);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);

        // 상단 왼쪽 칩은 **한 줄 콤팩트 알약** — 폭을 제한하고 넘치면 말줄임표.
        // v4.2.1 — 사용자 지적: 동그라미가 작아 누르기 어렵다. 32dp → 40dp 안팎으로 키우고,
        //  한 줄에 6개가 넉넉히 들어가도록 칩 폭을 줄인다(칩 글자는 "러스트 펫 · 33" 으로 간결하게).
        int screenW = ctx.getResources().getDisplayMetrics().widthPixels;
        float density = ctx.getResources().getDisplayMetrics().density;
        int iconGap = hudIconGap(screenW, density);
        int chipMin = hudChipMin(density);
        int iconSize = hudIconSize(screenW, density);
        this.iconSizePx = iconSize;
        // addIcon 은 아이콘마다 왼쪽 간격을 주므로 간격은 6개분이다.
        int iconsW = iconSize * 6 + iconGap * 6;
        int chipMax = Math.max(chipMin, screenW - iconsW - dp(20));
        bubbleMinY = hudBubbleMinY(0, iconSize, density);

        chip = new LinearLayout(ctx);
        chip.setOrientation(LinearLayout.HORIZONTAL);
        chip.setGravity(Gravity.CENTER_VERTICAL);
        chip.setPadding(dp(12), dp(6), dp(12), dp(6));
        chip.setBackground(pill(0xF2FFFFFF, dp(16)));
        chipText = new TextView(ctx);
        chipText.setTextColor(0xFF2C2733);
        chipText.setTextSize(12f);
        chipText.setTypeface(Typeface.DEFAULT_BOLD);
        chipText.setSingleLine(true);
        chipText.setEllipsize(android.text.TextUtils.TruncateAt.END);
        chipText.setMaxWidth(chipMax - dp(24));
        chipText.setText("러스트 펫 · 마을");
        chip.addView(chipText);
        // 요약 줄은 칩 아래 **둘째 줄** — 폭은 화면 폭에서 여백만 뺀 만큼, 넘치면 말줄임표.
        chromeText = new TextView(ctx);
        chromeText.setTextColor(0xFF5F5869);
        chromeText.setTextSize(10f);
        chromeText.setSingleLine(true);
        chromeText.setEllipsize(android.text.TextUtils.TruncateAt.END);
        chromeText.setMaxWidth(screenW - dp(20));
        chromeText.setPadding(dp(10), dp(3), dp(10), dp(3));
        chromeText.setBackground(pill(0xD9FFFFFF, dp(10)));
        chromeText.setVisibility(View.GONE);
        chip.setContentDescription("로봇마을 달력과 성장 기록");
        chip.setOnClickListener(v -> { if (world != null) VillageCalendar.show(ctx, world, serviceOn, host::onToggleService); });
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        clp.rightMargin = dp(6);
        top.addView(chip, clp);

        View spacer = new View(ctx);
        top.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1f));

        IconRow icons = new IconRow(ctx);
        addIcon(icons, "💰", "자산", iconSize, iconGap, v -> togglePanel(panelAsset));
        addIcon(icons, "📒", "장부", iconSize, iconGap, v -> togglePanel(panelLedger));
        addIcon(icons, "👁", "로봇 뷰", iconSize, iconGap, v -> toggleEyeView());
        addIcon(icons, "🏠", "마을 전체", iconSize, iconGap, v -> villageView());
        addIcon(icons, "🚗", "차고·수리소", iconSize, iconGap, v -> togglePanel(panelGarage));
        addIcon(icons, "⛶", "전체 화면", iconSize, iconGap, v -> setFullscreen(!full));
        top.addView(icons, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        topWrap.addView(top, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        // ---- 보조 동그라미 줄 — 오른쪽 위 여섯 개 **바로 아래**에 같은 크기·같은 모양으로.
        //  한 줄에 6개까지 들어가고, 더 늘면 자동으로 다음 줄이 생긴다(addIconAuto).
        iconRows = new LinearLayout(ctx);
        iconRows.setOrientation(LinearLayout.VERTICAL);
        iconRows.setGravity(Gravity.END);
        iconRows.setPadding(0, dp(6), 0, 0);
        topWrap.addView(iconRows, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        addIconAuto("🌳", "해솔마을", iconSize, iconGap, v -> {
            villageView();
            if (glue != null) glue.haesol();
            toast("해솔마을 · 67명의 이웃");
        });
        addIconAuto("🎣", "윤슬호 낚시터", iconSize, iconGap, v -> {
            villageView();
            if (glue != null) glue.destination("fish");
        });
        addIconAuto("🧭", "지도와 목적지", iconSize, iconGap, v -> {
            String[] places = {"🌍 궤도 비행 (지구 한 바퀴 · 400km · 중력 턴)", "🛸 우주 마을 (10배 확장 스카이 시티 · 6윙 · 5활동 · 1,800m)", "전체 지도", "두 도시 전경", "🚆 순환선 상행 탑승 · 밀어서 창밖 보기", "🚆 순환선 하행 탑승 · 밀어서 창밖 보기", "순환선 윤슬호역", "순환선 미래시역", "순환선 로켓마을역", "순환선 하늘공항역", "순환선 금융허브 중앙역", "순환선 솔빛산역", "🛳 유람선 탑승", "해솔항", "미래항", "솔빛사항", "미래시", "미래시 중앙공원", "새봄마을 건설 현장", "대통령 찾기", "미래시 생활시설", "미래시 테마 건물 10곳", "철도와 도로", "미래 연구단지", "교류 장부와 로봇 가족", "윤슬호", "낚시터", "해솔학교", "첨단개발 산업단지", "핵융합연구소", "해솔마을", "은빛성당", "새봄교회", "수덕사", "솔빛산 전경", "정상 정자", "🚡 정상 곤돌라 (에코 헥사 콜로니 ↔ 솔빛산 정상)", "🚡 케이블카 탑승", "🚌 해솔 버스 차고지", "🚌 미래 버스 차고지", "🏦 금융허브", "🏡 달빛 정원 마을", "🏯 한옥 강변 마을", "✈ 하늘공항", "✈ 하늘공항 여객기 1호 탑승 (1인칭)", "✈ 하늘공항 여객기 2호 탑승 (1인칭)", "🚀 로켓 마을 · 에코 헥사 콜로니", "🚀 스타쉽 발사대·메카질라 관람", "🚀 궤도 발사장 (전용 발사대·궤도 로켓)", "🚀 스타쉽 1인칭 탑승 (우주 도킹)", "🛸 에코 헥사 우주 거주지 전망", "🚁 관광 헬기 (금융허브 H 헬리패드 · 1인칭 조종석)"};
            String[] keys = {"earthOrbit", "spaceVillage", "map", "twin", "loopUp", "loopDown", "loop0", "loop1", "loop2", "loop3", "hubStation", "loop4", "cruise", "port0", "port1", "port2", "mirae", "central", "spring", "president", "amenities", "landmarks", "rail", "campus", "families", "lake", "fish", "school", "tech", "fusion", "east", "cathedral", "church", "temple", "mountain", "summit", "summitGondola", "cable", "busdepot0", "busdepot1", "hub", "district", "hanok", "airport", "plane0", "plane1", "rocket", "rocketWatch", "orbitPad", "rocketRide", "spaceHab", "heli"};
            new android.app.AlertDialog.Builder(ctx).setTitle("어디로 갈까요?").setItems(places, (dialog, i) -> {
                if ("president".equals(keys[i]) || "spring".equals(keys[i])) {
                    if (world == null || world.city == null) return;
                    int id = MiniJson.i(world.city.get("president"), -1);
                    if (id < 0 || id >= world.pets.size()) { toast("첫 선거 준비 중"); return; }
                    villageView();
                    if ("president".equals(keys[i])) {
                        select(id);
                        WorldPet p = world.pet(id);
                        toast("대통령 " + p.name + " · " + (p.atHome ? "집에서 쉬는 중" : p.hint));
                    } else {
                        toast("새봄마을 " + MiniJson.i(world.city.get("stage"),0) + "/6 · " + MiniJson.str(world.city.get("work"),""));
                    }
                    if (glue != null) glue.destination(keys[i]);
                    return;
                }
                if ("amenities".equals(keys[i])) {
                    String[] sites={"충전 쉼터","생활 상점","신호 기억 게임","만남터"};
                    new android.app.AlertDialog.Builder(ctx).setTitle("첫 번째 동네 둘러보기").setItems(sites,(dlg,k)->{
                        villageView(); if(glue!=null)glue.destination("amenity"+k);
                    }).show(); return;
                }
                if ("landmarks".equals(keys[i])) {
                    String[] sites={"별빛 천문대","로봇 도서관","양자 통신국","수직 농장","태양광 발전관","바다 수족관","모빌리티 공방","빛의 공연장","구름 호텔","미래 시계탑"};
                    new android.app.AlertDialog.Builder(ctx).setTitle("미래시 테마 건물").setItems(sites,(dlg,k)->{
                        villageView(); if(glue!=null)glue.destination("land"+k); toast(sites[k]);
                    }).show(); return;
                }
                if ("families".equals(keys[i])) { cityReport(); return; }
                villageView();
                if (glue != null) glue.destination(keys[i]);
                toast(places[i]);
            }).show();
        });
        addIconAuto("🧠", "지능·소문·GTP", iconSize, iconGap, v -> {
            hidePanels();
            showInfo();
        });
        soundBtn = addIconAuto("🔊", "효과음", iconSize, iconGap, v -> host.onSoundToggle());
        // v5.9.13 — 🌙 야경 모드: 누르는 동안만 금융허브 맨해튼 야경(창문 불빛·네온 첨탑) · 다시 누르면 늘 맑은 낮
        nightBtn = addIconAuto("🌙", "야경 모드", iconSize, iconGap, v -> host.onNightToggle());
        updateBtn = addIconAuto("⬆", "업데이트 확인", iconSize, iconGap, v -> host.onUpdateCheck());

        topBar = topWrap;
        FrameLayout.LayoutParams tlp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP);
        root.addView(topBar, tlp);
        // 요약 줄은 topBar 안에 넣지 않고 root 에 따로 얹는다 — 문구가 바뀌거나 숨겨져도
        // 버튼들이 든 topBar 는 다시 레이아웃되지 않는다(높이 고정).
        FrameLayout.LayoutParams chlp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(26), Gravity.TOP | Gravity.START);
        chlp.leftMargin = dp(12);
        chlp.rightMargin = dp(12);
        chlp.topMargin = dp(12) + iconSize * 2 + dp(8);
        chromeText.setGravity(Gravity.CENTER_VERTICAL);
        root.addView(chromeText, chlp);

        // ---- 하단 바
        LinearLayout bottom = new LinearLayout(ctx);
        bottom.setOrientation(LinearLayout.HORIZONTAL);
        bottom.setGravity(Gravity.CENTER_VERTICAL);
        bottom.setPadding(dp(8), dp(6), dp(8), dp(8));
        bottom.setBackground(pill(0xE6FFFFFF, dp(20)));

        // 왼쪽 상태 라벨은 **폭을 고정**하고 한 줄로 줄인다 — 입력창이 찌그러지지 않게.
        int whoW = Math.min(dp(88), Math.round(screenW * 0.195f));
        LinearLayout who = new LinearLayout(ctx);
        who.setOrientation(LinearLayout.VERTICAL);
        who.setPadding(dp(6), dp(2), dp(6), dp(2));
        TextView whoName = new TextView(ctx);
        whoName.setTextColor(0xFF2C2733);
        whoName.setTextSize(11f);
        whoName.setTypeface(Typeface.DEFAULT_BOLD);
        whoName.setSingleLine(true);
        whoName.setEllipsize(android.text.TextUtils.TruncateAt.END);
        whoName.setMaxWidth(whoW - dp(12));
        whoName.setText("로봇");
        who.setTag(whoName);
        TextView whoSub = new TextView(ctx);
        whoSub.setTextColor(0xFF7B7387);
        whoSub.setTextSize(9f);
        whoSub.setSingleLine(true);
        whoSub.setEllipsize(android.text.TextUtils.TruncateAt.END);
        whoSub.setMaxWidth(whoW - dp(12));
        who.addView(whoName);
        who.addView(whoSub);
        who.setOnClickListener(v -> {
            hidePanels();
            showInfo();
        });
        LinearLayout.LayoutParams whoLp = new LinearLayout.LayoutParams(whoW, ViewGroup.LayoutParams.WRAP_CONTENT);
        bottom.addView(who, whoLp);

        input = new EditText(ctx);
        input.setHint("로봇들에게 말해 보세요...");
        input.setTextSize(12f);
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_TEXT);
        // 가로 화면에서 입력창을 누르면 IME 가 화면을 다 덮는 '추출(전체화면) 입력창'을 띄웠다.
        // 두 플래그로 그 전체화면 입력을 막아, 키보드가 올라와도 아래 바·마을이 그대로 보이게 한다.
        input.setImeOptions(EditorInfo.IME_ACTION_SEND
                | EditorInfo.IME_FLAG_NO_EXTRACT_UI
                | EditorInfo.IME_FLAG_NO_FULLSCREEN);
        input.setBackground(pill(0xFFF1EEF6, dp(14)));
        input.setPadding(dp(12), dp(6), dp(12), dp(6));
        input.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEND) {
                sendBar();
                return true;
            }
            return false;
        });
        LinearLayout.LayoutParams ilp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        ilp.leftMargin = dp(4);
        ilp.rightMargin = dp(4);
        bottom.addView(input, ilp);

        micButton = barButton("말하기", 0xFF4E86E8, Color.WHITE);
        micButton.setOnClickListener(v -> host.onMic());
        bottom.addView(micButton);

        TextView teach = barButton("가르치기", 0xFFF2B233, 0xFF4A3300);
        teach.setOnClickListener(v -> host.onTeach());
        LinearLayout.LayoutParams tlp2 = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        tlp2.leftMargin = dp(4);
        bottom.addView(teach, tlp2);

        bottomBar = bottom;
        FrameLayout.LayoutParams blp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM);
        blp.leftMargin = dp(6);
        blp.rightMargin = dp(6);
        blp.bottomMargin = dp(6);
        root.addView(bottomBar, blp);

        // ---- 1인칭 바 — 로봇 눈높이일 때 하단 바 바로 위에 늘 눌리는 자리로 둔다.
        eyeBar = buildEyeBar();
        FrameLayout.LayoutParams elp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM);
        elp.leftMargin = dp(6);
        elp.rightMargin = dp(6);
        elp.bottomMargin = dp(58);
        root.addView(eyeBar, elp);

        // ---- 건물 실내 막대(상단) — 건물 이름·정보와 나가기 버튼
        buildingBar = buildBuildingBar();
        FrameLayout.LayoutParams blp2 = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP);
        blp2.leftMargin = dp(8);
        blp2.rightMargin = dp(8);
        blp2.topMargin = dp(74);
        root.addView(buildingBar, blp2);

        // ---- 패널들
        panelAsset = buildPanel("💰 마을 자산", body -> assetBody = body);
        panelLedger = buildLedgerPanel();
        panelInfo = buildPanel("🤖 로봇 정보", body -> infoBody = body);
        panelTune = buildTunePanel();
        // 차고 패널 맨 아래에 [차량 튜닝] 단추 — 상단 아이콘을 늘리지 않고도 바로 들어간다.
        TextView tuneEntry = barButton("🔧 선택한 로봇 차량 튜닝", 0xFF4E86E8, 0xFFFFFFFF, 12);
        tuneEntry.setOnClickListener(v -> togglePanel(panelTune));
        panelGarage = buildPanel("🚗 차고 · 수리소 · 공장", body -> garageBody = body, tuneEntry);

        // ---- 전체 화면에서만 보이는 [돌아오기] 단추(오른쪽 위)
        fullExit = new TextView(ctx);
        fullExit.setText("⛶");
        fullExit.setTextSize(15f);
        fullExit.setGravity(Gravity.CENTER);
        fullExit.setTextColor(0xF2FFFFFF);
        fullExit.setBackground(pill(0x66000000, dp(18)));
        int fe = dp(38);
        FrameLayout.LayoutParams flp = new FrameLayout.LayoutParams(fe, fe,
                Gravity.TOP | Gravity.END);
        flp.topMargin = dp(10);
        flp.rightMargin = dp(10);
        fullExit.setVisibility(View.GONE);
        fullExit.setOnClickListener(v -> setFullscreen(false));
        root.addView(fullExit, flp);

        toast = new TextView(ctx);
        toast.setTextColor(Color.WHITE);
        toast.setTextSize(12f);
        toast.setBackground(pill(0xE6404A63, dp(16)));
        toast.setPadding(dp(14), dp(8), dp(14), dp(8));
        toast.setVisibility(View.GONE);
        FrameLayout.LayoutParams tolp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        tolp.topMargin = dp(40);
        root.addView(toast, tolp);
    }

    private TextView barButton(String text, int bg, int fg, float sizeDp) {
        TextView b = new TextView(ctx);
        b.setText(text);
        b.setTextSize(11.5f);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setTextColor(fg);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(sizeDp), dp(8), dp(sizeDp), dp(8));
        b.setSingleLine(true);
        b.setBackground(ripplePill(bg, dp(14), 0x55FFFFFF));
        return b;
    }

    /** 1인칭 바 — [✕ 1인칭 나가기] [‹] [🤖 이름] [›]. 로봇 눈높이일 때만 보인다. */
    private View buildEyeBar() {
        LinearLayout row = new LinearLayout(ctx);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(5), dp(4), dp(5), dp(4));
        row.setBackground(pill(0xF2FFFFFF, dp(18)));
        row.setElevation(dp(8));
        row.setVisibility(View.GONE);

        TextView leave = barButton("✕ 1인칭 나가기", 0xFF3A3444, 0xFFFFFFFF, 10);
        leave.setOnClickListener(v -> exitEye());
        row.addView(leave);

        TextView prev = barButton("‹ 이전", 0xFFF0EDF6, 0xFF3A3444, 9);
        prev.setOnClickListener(v -> switchEye(-1));
        LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        plp.leftMargin = dp(6);
        row.addView(prev, plp);

        eyeName = new TextView(ctx);
        eyeName.setText("🤖 로봇");
        eyeName.setTextSize(11.5f);
        eyeName.setTypeface(Typeface.DEFAULT_BOLD);
        eyeName.setTextColor(0xFF2C2733);
        eyeName.setGravity(Gravity.CENTER);
        eyeName.setSingleLine(true);
        eyeName.setEllipsize(android.text.TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams nlp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        nlp.leftMargin = dp(4);
        nlp.rightMargin = dp(4);
        row.addView(eyeName, nlp);

        TextView next = barButton("다음 ›", 0xFFF0EDF6, 0xFF3A3444, 9);
        next.setOnClickListener(v -> switchEye(1));
        row.addView(next);
        return row;
    }

    private boolean eyeOn() {
        return glue != null && glue.eyeOn();
    }

    /** 건물 실내 막대 — 상단에 뜨는 건물 이름·정보 + [✕ 건물 나가기]. */
    private View buildBuildingBar() {
        LinearLayout col = new LinearLayout(ctx);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(12), dp(8), dp(10), dp(9));
        col.setBackground(pill(0xF7FFFFFF, dp(16)));
        col.setElevation(dp(8));
        col.setVisibility(View.GONE);

        LinearLayout head = new LinearLayout(ctx);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);

        buildingTitle = new TextView(ctx);
        buildingTitle.setTextColor(0xFF2C2733);
        buildingTitle.setTextSize(13f);
        buildingTitle.setTypeface(Typeface.DEFAULT_BOLD);
        buildingTitle.setSingleLine(true);
        buildingTitle.setEllipsize(android.text.TextUtils.TruncateAt.END);
        buildingTitle.setText("건물");
        head.addView(buildingTitle, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        TextView leave = barButton("✕ 건물 나가기", 0xFF3A3444, 0xFFFFFFFF, 9);
        leave.setOnClickListener(v -> exitBuilding());
        LinearLayout.LayoutParams llp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        llp.leftMargin = dp(6);
        head.addView(leave, llp);
        col.addView(head);

        buildingSub = new TextView(ctx);
        buildingSub.setTextColor(0xFF4A4457);
        buildingSub.setTextSize(11f);
        buildingSub.setSingleLine(true);
        buildingSub.setEllipsize(android.text.TextUtils.TruncateAt.END);
        buildingSub.setPadding(0, dp(3), 0, 0);
        col.addView(buildingSub);

        buildingDetail = new TextView(ctx);
        buildingDetail.setTextColor(0xFF7B7387);
        buildingDetail.setTextSize(10f);
        buildingDetail.setSingleLine(true);
        buildingDetail.setEllipsize(android.text.TextUtils.TruncateAt.END);
        col.addView(buildingDetail);
        return col;
    }

    /** 지금 건물 실내인가. */
    public boolean inBuilding() {
        return glue != null && glue.inBuilding();
    }

    /** 건물을 탭했다 — 그 건물 실내로 들어간다. */
    public void enterBuilding(int index) {
        if (glue == null) return;
        if (observer) setObserver(false);
        if (glue.eyeOn()) {
            glue.setEye(-1);
            refreshEyeBar();
        }
        int got = glue.enterBuilding(index);
        if (got < 0) {
            toast("이 건물에는 들어갈 수 없어요");
            return;
        }
        buildingIndex = got;
        refreshBuilding();
        buildingBar.setVisibility(View.VISIBLE);
        refreshChrome();
        hidePanels();
        toast("문이 열렸어요 — 둘러보고 [✕ 건물 나가기]로 나와요");
    }

    /** 건물에서 마을로 나온다. */
    public void exitBuilding() {
        if (glue != null) glue.exitBuilding();
        buildingIndex = -1;
        buildingBar.setVisibility(View.GONE);
        refreshChrome();
        refreshBubbleText();
        toast("마을로 나왔어요");
    }

    /** 건물 이름·주인·단계·시설 상태를 러스트에서 받아 막대에 채운다. */
    private void refreshBuilding() {
        if (glue == null || buildingIndex < 0) return;
        String info = glue.buildingInfo(buildingIndex);
        if (info == null || info.isEmpty()) return;
        String name = "건물";
        String owner = "";
        String tier = "";
        String detail = "";
        String state = "";
        for (String line : info.split("\n")) {
            int eq = line.indexOf('=');
            if (eq <= 0) continue;
            String k = line.substring(0, eq);
            String val = line.substring(eq + 1);
            if ("name".equals(k)) name = val;
            else if ("owner".equals(k)) owner = val;
            else if ("tier".equals(k)) tier = val;
            else if ("detail".equals(k)) detail = val;
            else if ("state".equals(k)) state = val;
        }
        StringBuilder sub = new StringBuilder();
        if (!owner.isEmpty()) sub.append("🤖 ").append(owner);
        if (!tier.isEmpty()) sub.append(sub.length() > 0 ? " · " : "").append(tier).append("단계 보금자리");
        if (!state.isEmpty()) sub.append(sub.length() > 0 ? " · " : "").append(state);
        buildingTitle.setText("🏠 " + name);
        buildingSub.setText(sub.toString());
        buildingDetail.setText(detail.isEmpty() ? "" : "🪑 " + detail);
    }

    /** 지금 로봇 눈높이인가 — 켜져 있을 때만 1인칭 바를 보인다. */
    public boolean refreshEyeBar() {
        boolean on = eyeOn() && !observer;
        if (eyeBar != null) eyeBar.setVisibility(on ? View.VISIBLE : View.GONE);
        if (on && eyeName != null) {
            WorldPet p = world == null ? null : world.pet(selected);
            eyeName.setText(p == null ? "🤖 로봇" : "🤖 " + p.name);
        }
        return on;
    }

    /** 1인칭에서 나온다 — 마을 시점으로. */
    public void exitEye() {
        if (glue != null) glue.setEye(-1);
        refreshEyeBar();
        refreshBubbleText();
        toast("1인칭에서 나왔어요 — 마을 시점으로");
    }

    /** 1인칭을 유지한 채 다른 로봇의 눈으로 옮긴다. */
    private void switchEye(int dir) {
        if (world == null || world.pets.isEmpty()) return;
        int n = world.pets.size();
        int idx = ((selected + dir) % n + n) % n;
        selected = idx;
        host.onSelect(idx);
        if (glue != null) glue.setEye(idx);
        refreshBubbleText();
        refreshEyeBar();
        WorldPet p = world.pet(idx);
        toast((p == null ? "로봇" : p.name) + "의 눈으로 보는 중");
    }

    private TextView barButton(String text, int bg, int fg) {
        return barButton(text, bg, fg, 9);
    }

    private void addIcon(LinearLayout row, String glyph, String desc, int size, int gap, View.OnClickListener click) {
        addIconView(row, glyph, desc, size, gap, click);
    }

    private TextView addIconView(LinearLayout row, String glyph, String desc, int size, int gap, View.OnClickListener click) {
        TextView b = new TextView(ctx);
        b.setText(glyph);
        // 동그라미가 40dp 안팎으로 커진 만큼 글자도 키운다(예전 13.5/15 → 15/17.5).
        b.setTextSize(size <= dp(34) ? 15f : 16.5f);
        b.setGravity(Gravity.CENTER);
        b.setContentDescription(desc);
        b.setBackground(ripplePill(0xE6FFFFFF, size, 0x66263244));
        b.setClickable(true);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(size, size);
        lp.leftMargin = gap;
        row.addView(b, lp);
        b.setOnClickListener(click);
        return b;
    }

    /**
     * 아이콘 줄 — 시각 동그라미 크기·간격은 그대로 두고, 손가락은 동그라미마다 48dp 안팎의
     * 넉넉한 영역으로 받는다. 동그라미 사이 틈새(hit target 사이)도 이 줄이 받아서 뒤쪽
     * 3D 화면으로 터치가 새지 않는다.
     */
    private final class IconRow extends LinearLayout {
        private final int minTouchPx = Math.round(48 * ctx.getResources().getDisplayMetrics().density);
        private View pressed;

        IconRow(android.content.Context c) {
            super(c);
            setOrientation(LinearLayout.HORIZONTAL);
            setGravity(Gravity.CENTER_VERTICAL);
        }

        private View nearest(float x, float y) {
            View best = null;
            float bestD = Float.MAX_VALUE;
            for (int i = 0; i < getChildCount(); i++) {
                View ch = getChildAt(i);
                if (ch.getVisibility() != View.VISIBLE) continue;
                float cx = ch.getLeft() + ch.getWidth() * 0.5f;
                float cy = ch.getTop() + ch.getHeight() * 0.5f;
                float hw = Math.max(ch.getWidth(), minTouchPx) * 0.5f;
                float hh = Math.max(ch.getHeight(), minTouchPx) * 0.5f;
                if (Math.abs(x - cx) <= hw && Math.abs(y - cy) <= hh) {
                    float d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
                    if (d < bestD) { bestD = d; best = ch; }
                }
            }
            return best;
        }

        private void forward(View ch, MotionEvent ev, boolean clamp) {
            MotionEvent copy = MotionEvent.obtain(ev);
            float lx = ev.getX() - ch.getLeft();
            float ly = ev.getY() - ch.getTop();
            if (clamp) {
                lx = Math.max(1f, Math.min(ch.getWidth() - 1f, lx));
                ly = Math.max(1f, Math.min(ch.getHeight() - 1f, ly));
            }
            copy.setLocation(lx, ly);
            ch.dispatchTouchEvent(copy);
            copy.recycle();
        }

        private void cancelPressed() {
            if (pressed == null) return;
            MotionEvent ev = MotionEvent.obtain(0, 0, MotionEvent.ACTION_CANCEL, 1f, 1f, 0);
            forward(pressed, ev, false);
            ev.recycle();
            pressed = null;
        }

        @Override
        public boolean dispatchTouchEvent(MotionEvent ev) {
            int action = ev.getActionMasked();
            if (action == MotionEvent.ACTION_DOWN) {
                cancelPressed();
                pressed = nearest(ev.getX(), ev.getY());
                if (pressed == null) return false;
                forward(pressed, ev, false);
                return true;
            }
            if (pressed != null) {
                if (action == MotionEvent.ACTION_MOVE) {
                    if (nearest(ev.getX(), ev.getY()) != pressed) { cancelPressed(); return true; }
                    forward(pressed, ev, true);
                    return true;
                }
                if (action == MotionEvent.ACTION_UP) {
                    View up = pressed;
                    pressed = null;
                    if (nearest(ev.getX(), ev.getY()) != up) {
                        MotionEvent c = MotionEvent.obtain(ev);
                        c.setAction(MotionEvent.ACTION_CANCEL);
                        forward(up, c, false);
                        c.recycle();
                        return true;
                    }
                    forward(up, ev, true);
                    return true;
                }
                if (action == MotionEvent.ACTION_CANCEL) { cancelPressed(); return true; }
            }
            return super.dispatchTouchEvent(ev);
        }
    }

    /**
     * 보조 동그라미 줄에 한 알 붙인다 — 한 줄에 6개까지, 넘으면 다음 줄을 만들어 쌓는다.
     * 줄은 오른쪽 정렬이라 첫 줄 여섯 개 바로 아래에 나란히 선다(v4.2.1).
     */
    private TextView addIconAuto(String glyph, String desc, int size, int gap, View.OnClickListener click) {
        if (iconRows == null) return null;
        if (iconRowLast == null || iconRowLast.getChildCount() >= 6) {
            IconRow row = new IconRow(ctx);
            row.setGravity(Gravity.END);
            LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            if (iconRowLast != null) rlp.topMargin = dp(4);
            iconRows.addView(row, rlp);
            iconRowLast = row;
        }
        return addIconView(iconRowLast, glyph, desc, size, gap, click);
    }

    /** v5.9.13 — 야경 모드 상태를 단추에 반영한다(🌙 꺼짐 / ☀ 켜짐). */
    public void setNightState(boolean on) {
        if (nightBtn == null) return;
        nightBtn.setText(on ? "☀" : "🌙");
        nightBtn.setContentDescription(on ? "야경 모드 켜짐 — 눌러서 맑은 낮으로" : "야경 모드 — 눌러서 맨해튼 야경 보기");
        nightBtn.setAlpha(on ? 1f : 0.85f);
    }

    /** 효과음 상태를 단추에 반영한다(🔊 켜짐 / 🔇 꺼짐). */
    public void setSoundState(boolean on) {
        soundOn = on;
        if (soundBtn == null) return;
        soundBtn.setText(on ? "🔊" : "🔇");
        soundBtn.setContentDescription(on ? "효과음 켜짐 — 눌러서 끄기" : "효과음 꺼짐 — 눌러서 켜기");
        soundBtn.setAlpha(on ? 1f : 0.62f);
    }

    public boolean soundOn() {
        return soundOn;
    }

    /** 업데이트 확인 중에는 ⏳ 로 바꿔 눌린 것을 알린다. */
    public void setUpdateBusy(boolean busy) {
        if (updateBtn == null) return;
        updateBtn.setText(busy ? "⏳" : "⬆");
        updateBtn.setAlpha(busy ? 0.6f : 1f);
        updateBtn.setEnabled(!busy);
    }

    private interface BodySetter {
        void set(TextView body);
    }

    private View buildPanel(String title, BodySetter setter) {
        return buildPanel(title, setter, null);
    }

    private View buildPanel(String title, BodySetter setter, View footer) {
        LinearLayout panel = new LinearLayout(ctx);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setBackground(pill(0xF7FFFFFF, dp(18)));
        panel.setPadding(dp(14), dp(12), dp(14), dp(10));
        panel.setVisibility(View.GONE);
        panel.setElevation(dp(6));

        LinearLayout head = new LinearLayout(ctx);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        TextView t = new TextView(ctx);
        t.setText(title);
        t.setTextSize(13.5f);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setTextColor(0xFF2C2733);
        head.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView close = new TextView(ctx);
        close.setText("닫기");
        close.setTextSize(11f);
        close.setTextColor(0xFF4E86E8);
        close.setPadding(dp(8), dp(4), dp(4), dp(4));
        close.setOnClickListener(v -> panel.setVisibility(View.GONE));
        head.addView(close);
        panel.addView(head);

        ScrollView scroll = new ScrollView(ctx);
        TextView body = new TextView(ctx);
        body.setTextSize(11.5f);
        body.setTextColor(0xFF39323F);
        body.setLineSpacing(dp(3), 1f);
        scroll.addView(body);
        panel.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        setter.set(body);
        if (footer != null) {
            LinearLayout.LayoutParams flp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            flp.topMargin = dp(6);
            panel.addView(footer, flp);
        }

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        lp.leftMargin = dp(10);
        lp.rightMargin = dp(10);
        lp.topMargin = dp(58);
        lp.bottomMargin = dp(64);
        root.addView(panel, lp);
        return panel;
    }

    /**
     * 🔧 차량 튜닝 패널(v4.1.4) — 선택한 로봇의 차·모터·타이어·로봇 부품을 직접 올린다.
     *
     * <p>지금 등급과 성능(최고 속도·코너링·가속), 다음 단계 값, 로봇 잔고를 보여 주고
     * 단추 네 개로 바로 튜닝한다. 값과 성능은 화면이 계산하지 않고 **엔진이 준 숫자**를 그대로 쓴다
     * (엔진의 차 속도 표와 화면이 어긋나지 않게).</p>
     */
    private View buildTunePanel() {
        LinearLayout panel = new LinearLayout(ctx);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setBackground(pill(0xF7FFFFFF, dp(18)));
        panel.setPadding(dp(14), dp(12), dp(14), dp(10));
        panel.setVisibility(View.GONE);
        panel.setElevation(dp(6));

        LinearLayout head = new LinearLayout(ctx);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        TextView t = new TextView(ctx);
        t.setText("🔧 차량 튜닝");
        t.setTextSize(13.5f);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setTextColor(0xFF2C2733);
        head.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView close = new TextView(ctx);
        close.setText("닫기");
        close.setTextSize(11f);
        close.setTextColor(0xFF4E86E8);
        close.setPadding(dp(8), dp(4), dp(4), dp(4));
        close.setOnClickListener(v -> panel.setVisibility(View.GONE));
        head.addView(close);
        panel.addView(head);

        ScrollView scroll = new ScrollView(ctx);
        LinearLayout col = new LinearLayout(ctx);
        col.setOrientation(LinearLayout.VERTICAL);
        tuneBody = new TextView(ctx);
        tuneBody.setTextSize(11.5f);
        tuneBody.setTextColor(0xFF39323F);
        tuneBody.setLineSpacing(dp(3), 1f);
        tuneBody.setPadding(0, dp(4), 0, dp(6));
        col.addView(tuneBody);

        tuneMotorBtn = tuneButton(1);
        tuneTireBtn = tuneButton(2);
        tunePartsBtn = tuneButton(3);
        tuneCarBtn = tuneButton(0);
        LinearLayout row1 = tuneRow(tuneMotorBtn, tuneTireBtn);
        LinearLayout row2 = tuneRow(tunePartsBtn, tuneCarBtn);
        col.addView(row1);
        LinearLayout.LayoutParams r2lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        r2lp.topMargin = dp(5);
        col.addView(row2, r2lp);
        scroll.addView(col);
        panel.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        lp.leftMargin = dp(10);
        lp.rightMargin = dp(10);
        lp.topMargin = dp(58);
        lp.bottomMargin = dp(64);
        root.addView(panel, lp);
        return panel;
    }

    /** 튜닝 단추 하나 — part 0 차 · 1 모터 · 2 타이어 · 3 로봇 부품. */
    private TextView tuneButton(int part) {
        TextView b = new TextView(ctx);
        b.setText("—");
        b.setTextSize(11f);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setTextColor(Color.WHITE);
        b.setGravity(Gravity.CENTER);
        b.setPadding(dp(6), dp(9), dp(6), dp(9));
        b.setBackground(pill(0xFF4E86E8, dp(14)));
        b.setOnClickListener(v -> {
            if (world == null) return;
            WorldPet p = world.pet(selected);
            if (p == null) return;
            host.onTune(p.id, part);
        });
        return b;
    }

    /** 단추 두 개를 반씩 나눠 놓는 줄. */
    private LinearLayout tuneRow(TextView a, TextView b) {
        LinearLayout row = new LinearLayout(ctx);
        row.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        lp.rightMargin = dp(4);
        row.addView(a, lp);
        LinearLayout.LayoutParams lp2 = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        lp2.leftMargin = dp(4);
        row.addView(b, lp2);
        return row;
    }

    /** 튜닝 패널 내용 — 지금 성능·다음 값·잔고와 단추 글자. */
    private void refreshTune() {
        if (world == null || tuneBody == null) return;
        WorldPet p = world.pet(selected);
        if (p == null) {
            tuneBody.setText("로봇이 아직 없어요");
            return;
        }
        StringBuilder b = new StringBuilder();
        b.append(p.name).append("의 차 — ").append(p.car == 0 ? "아직 없음(걸어 다님)" : p.carName).append('\n');
        if (p.car > 0) {
            b.append("⚙ ").append(p.motorName).append("  🛞 ").append(p.tireName)
                    .append("  🦿 ").append(p.partsName).append('\n');
            b.append(String.format(java.util.Locale.KOREA,
                    "최고 속도 %.1f m/s · 코너링 %.2f g · 가속 %.1f m/s²%n", p.carTop, p.carGrip, p.carAccel));
        } else {
            b.append("🦿 로봇 부품 ").append(p.partsName).append('\n');
            b.append("차를 사면 서킷 레이스에서 6~10 m/s 로 달려요.\n");
        }
        b.append("💰 잔고 ").append(WorldPet.won(p.money)).append('\n');
        b.append("벌이는 수리소·차고가 아니라 이 화면에서 바로 튜닝하면 돼요.");
        tuneBody.setText(b.toString());

        setTuneButton(tuneMotorBtn, "모터", p.motorCost, p.money, p.car == 0);
        setTuneButton(tuneTireBtn, "타이어", p.tireCost, p.money, p.car == 0);
        setTuneButton(tunePartsBtn, "로봇 부품", p.partCost, p.money, false);
        setTuneButton(tuneCarBtn, p.car == 0 ? "차 사기" : "차 바꾸기", p.carCost, p.money, false);
    }

    private void setTuneButton(TextView b, String label, long cost, long money, boolean needCar) {
        if (b == null) return;
        if (cost <= 0) {
            b.setText("✔ " + label + " 최고 등급");
            b.setBackground(pill(0xFFC9C3D2, dp(14)));
            b.setEnabled(false);
            return;
        }
        String price = WorldPet.won(cost);
        if (needCar) {
            b.setText(label + "\n차부터 사세요");
            b.setBackground(pill(0xFFBFB7C9, dp(14)));
            b.setEnabled(false);
            return;
        }
        b.setText(label + "\n" + price);
        b.setEnabled(money >= cost);
        b.setBackground(pill(money >= cost ? 0xFF4E86E8 : 0xFFBFB7C9, dp(14)));
    }

    private View buildLedgerPanel() {
        LinearLayout panel = new LinearLayout(ctx);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setBackground(pill(0xF7FFFFFF, dp(18)));
        panel.setPadding(dp(14), dp(12), dp(14), dp(10));
        panel.setVisibility(View.GONE);
        panel.setElevation(dp(6));

        LinearLayout head = new LinearLayout(ctx);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        TextView t = new TextView(ctx);
        t.setText("📒 마을 장부");
        t.setTextSize(13.5f);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setTextColor(0xFF2C2733);
        head.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView close = new TextView(ctx);
        close.setText("닫기");
        close.setTextSize(11f);
        close.setTextColor(0xFF4E86E8);
        close.setOnClickListener(v -> panel.setVisibility(View.GONE));
        head.addView(close);
        panel.addView(head);

        LinearLayout tabs = new LinearLayout(ctx);
        tabs.setOrientation(LinearLayout.HORIZONTAL);
        String[][] defs = {{"sum", "요약"}, {"big", "큰 거래·경기"}, {"wallet", "로봇 지갑"}};
        for (String[] d : defs) {
            TextView b = barButton(d[1], 0xFFF0EDF6, 0xFF4A4457);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            lp.rightMargin = dp(4);
            tabs.addView(b, lp);
            b.setOnClickListener(v -> {
                ledgerTab = d[0];
                refreshLedger();
            });
            ledgerTabs.add(b);
        }
        panel.addView(tabs);
        for (TextView b : ledgerTabs) {
            b.setPadding(dp(6), dp(6), dp(6), dp(6));
            b.setTextSize(11f);
        }

        ScrollView scroll = new ScrollView(ctx);
        ledgerBody = new TextView(ctx);
        ledgerBody.setTextSize(11.5f);
        ledgerBody.setLineSpacing(dp(3), 1f);
        scroll.addView(ledgerBody);
        panel.addView(scroll, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        lp.leftMargin = dp(10);
        lp.rightMargin = dp(10);
        lp.topMargin = dp(58);
        lp.bottomMargin = dp(64);
        root.addView(panel, lp);
        return panel;
    }

    // ------------------------------------------------------------ 상태 반영

    /** 새 월드 스냅샷 — 글자·이름표·말풍선을 다시 그린다. */
    private void cityReport() {
        if (world == null || world.city == null) return;
        List<Object> accounts = MiniJson.asArray(world.city.get("books"));
        if (accounts.size() < 3) return;
        int voterCount = Math.max(1, world.pets.size());
        StringBuilder b = new StringBuilder("해솔 100대 · 미래 100대 · 로켓 마을 50대\n");
        b.append(String.format(java.util.Locale.KOREA,
            "제%d대 대통령 %s · %d표 / %d표\n마을 시간 7일마다 1인 1표로 선출\n새봄마을 %d/6 · %s\n건설비 %,d원 / 3,000,000원\n대출 없이 현금 1,010만원 이상인 주민이 자율 참여해요.\n\n",
            MiniJson.i(world.city.get("term"),0), MiniJson.str(world.city.get("leader"),"선거 준비 중"),
            MiniJson.i(world.city.get("votes"),0), voterCount, MiniJson.i(world.city.get("stage"),0),
            MiniJson.str(world.city.get("work"),""), MiniJson.l(world.city.get("built"),0)));
        b.append("무상교통 — 버스 0원 · 열차 0원 (요금 징수 없음)\n버스 4대 24시간 대순환 · 주간조 06:00~21:30 · 야간조 22:00~05:30 (야간수당 +50%)\n기사 교대 준비 30분(21:30~22:00 · 05:30~06:00)은 로봇 기사 없이 🤖 자율주행(급여 없음)\n도시 주민은 각자 자율로 이동·산책·상점·나들이를 다녀요\n\n");
        String[] labels = {"교통 수입", "해솔 특산품 매출", "미래 부품 매출"};
        for(int i=0;i<3;i++) b.append(labels[i]).append("  ").append(String.format(java.util.Locale.KOREA,"%,d원\n",MiniJson.l(accounts.get(i),0)));
        b.append(String.format(java.util.Locale.KOREA,"미래시 생활 상점 매출  %,d원\n",MiniJson.l(world.city.get("living"),0)));
        List<Object> goals = MiniJson.asArray(world.city.get("activities"));
        String[] activities={"집","충전","장보기","게임","친구 만나기","산책·귀가","도시 교류"};
        if(goals.size()==activities.length){
            b.append("\n미래시 주민의 현재 활동과 목적지\n");
            for(int j=0;j<activities.length;j++) b.append(activities[j]).append(" ").append(MiniJson.i(goals.get(j),0)).append(j%3==2?"대\n":"대  ");
            b.append("\n\n");
        }
        long sales=MiniJson.l(accounts.get(2),0);
        b.append("미래시 증축 ").append(Math.min(20,sales/250000)).append("/20 · 부품 매출 25만원마다 한 곳씩 두 차례 증축\n");
        List<Object> kids = MiniJson.asArray(world.city.get("children"));
        b.append("\n자녀 로봇 ").append(kids.size()).append("대\n두 도시의 교류 파트너가 세 번 이상 만나고 서로 친밀도가 70% 이상이면 아이가 태어나요.\n");
        String[] traits = {"다정","활발","호기심","소심","느긋","깐깐"};
        for(Object child:kids){
            java.util.Map<String,Object> f=MiniJson.asObject(child);
            int k=MiniJson.i(f.get("k"),0);
            b.append("\n별솔").append(k+1).append(" · ").append(world.pet(44+k).name).append(" + ").append(world.pet(100+k).name).append("\n");
            List<Object> mix=MiniJson.asArray(f.get("mix"));
            for(int i=0;i<Math.min(mix.size(),6);i++){
                float value=MiniJson.f(mix.get(i),0);
                if(value>0) b.append(traits[i]).append(" ").append(Math.round(value*100)).append("%  ");
            }
            b.append("\n최근 반응 · ").append(MiniJson.str(f.get("reaction"),"기쁨")).append("\n");
        }
        new android.app.AlertDialog.Builder(ctx).setTitle("두 도시의 하루").setMessage(b.toString()).setPositiveButton("닫기",null).show();
    }

    public void update(WorldSnapshot snapshot) {
        if (snapshot == null || !snapshot.ok) return;
        world = snapshot;
        selected = Math.max(0, Math.min(snapshot.selected, snapshot.pets.size() - 1));
        WorldPet sel = snapshot.pet(selected);
        if (sel != null) {
            TextView name = (TextView) ((LinearLayout) bottomBar.getChildAt(0)).getChildAt(0);
            TextView sub = (TextView) ((LinearLayout) bottomBar.getChildAt(0)).getChildAt(1);
            name.setText(sel.chipLine());
            String subLine = sel.state.name;
            if (sel.rideLabel != null && !sel.rideLabel.isEmpty()) subLine += " · " + sel.rideLabel + " 타는 중";
            else if (sel.atHome) subLine += " · 집에서 쉬는 중";
            if (sel.tendency != null && !sel.tendency.isEmpty()) subLine += " · " + sel.tendency;
            sub.setText(subLine);
            input.setHint(sel.name + "에게 말해 보세요...");
        }
        // 이름표는 3D 머리 위 스프라이트가 그리므로 HUD 에서는 300개를 매번 measure 하지 않는다.
        ensureLabels(snapshot.pets.size());
        refreshBubbleText();
        startFrameSync();
        refreshEyeBar();
        // 건물 실내면 단계·상태가 바뀔 수 있으니 막대도 다시 채운다.
        if (buildingBar != null && buildingBar.getVisibility() == View.VISIBLE) refreshBuilding();
        chipText.setText(VillageCalendar.label(snapshot.clock) + (serviceOn ? " · 24h" : ""));
        if (panelAsset.getVisibility() == View.VISIBLE) refreshAsset();
        if (panelLedger.getVisibility() == View.VISIBLE) refreshLedger();
        if (panelInfo.getVisibility() == View.VISIBLE) refreshInfo();
        if (panelGarage.getVisibility() == View.VISIBLE) refreshGarage();
        if (panelTune.getVisibility() == View.VISIBLE) refreshTune();
    }

    private void ensureLabels(int count) {
        while (bubbles.size() < count) {
            final int idx = bubbles.size();
            TextView b = new TextView(ctx);
            b.setTextSize(11f);
            b.setTextColor(0xFF2C2733);
            b.setBackground(pill(0xF2FFFFFF, dp(12)));
            b.setPadding(dp(10), dp(6), dp(10), dp(6));
            b.setMaxWidth(dp(210));
            b.setVisibility(View.GONE);
            b.setOnClickListener(v -> onPick(idx));
            labelsLayer.addView(b, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            bubbles.add(b);
            bubbleText.add("");
            bubbleSize.add(new int[]{0, 0});
        }
    }

    /** 화면에 보일 이름표·말풍선을 정한다 — 고른 로봇은 최근 한 줄, 말하는 로봇은 한국어 대화(가까운 8마리) · 나머지는 신호 기호. */
    private void refreshBubbleText() {
        if (world == null) return;
        ensureLabels(world.pets.size());
        boolean any = false;
        boolean changed = false;
        // v5.9.6 — 고르지 않은 로봇도 지금 실제로 말하는 중(p.say)이면 한국어 대화를 말풍선에 그대로 보여 준다.
        //  화면이 글자로 뒤덮이지 않게 고른 로봇 가까이서 말하는 8마리까지만 고르고, 나머지는 신호 기호로 줄인다.
        final int MAX_TALK = 8;
        int np = world.pets.size();
        WorldPet sel = world.pet(selected);
        float selX = sel == null ? 0f : sel.x, selZ = sel == null ? 0f : sel.z;
        int[] idx = new int[np];
        float[] dist = new float[np];
        int cnt = 0;
        for (int i = 0; i < np; i++) {
            if (i == selected) continue;
            WorldPet q = world.pets.get(i);
            if (q.say == null || q.say.isEmpty()) continue;
            float dx = q.x - selX, dz = q.z - selZ;
            idx[cnt] = i;
            dist[cnt] = dx * dx + dz * dz;
            cnt++;
        }
        boolean[] showTalk = new boolean[np];
        for (int k = 0; k < Math.min(MAX_TALK, cnt); k++) {
            int bi = k;
            for (int j = k + 1; j < cnt; j++) if (dist[j] < dist[bi]) bi = j;
            float td = dist[k]; dist[k] = dist[bi]; dist[bi] = td;
            int ti = idx[k]; idx[k] = idx[bi]; idx[bi] = ti;
            showTalk[idx[k]] = true;
        }
        for (int i = 0; i < world.pets.size(); i++) {
            WorldPet p = world.pets.get(i);
            String text = "";
            // 고른 로봇은 1,000가지 표현 엔진이 고른 **한마디**를 말풍선에 그대로 띄운다.
            if (i == selected && p.say != null && !p.say.isEmpty()) {
                text = p.say;
            } else if (i == selected && p.hint != null && !p.hint.isEmpty()) {
                text = p.hint;
            } else if (showTalk[i]) {
                text = p.say;
            } else {
                Talk t = world.talkOf(p.id);
                if (t != null) {
                    boolean sends = t.fromId == p.id;
                    String glyph = sends ? t.signalGlyph : t.replyGlyph;
                    String code = sends ? t.signalCode : t.replyCode;
                    if (glyph == null || glyph.isEmpty()) glyph = sends ? "♪" : "·";
                    text = code == null || code.isEmpty() ? glyph : glyph + " " + code;
                }
            }
            if (!text.isEmpty()) any = true;
            if (i < bubbleText.size() && !text.equals(bubbleText.get(i))) {
                bubbleText.set(i, text);
                changed = true;
                TextView b = bubbles.get(i);
                b.setText(text);
                b.setTextSize(i == selected ? 11f : 10f);
                b.setVisibility(View.GONE);
                if (!text.isEmpty()) {
                    b.measure(View.MeasureSpec.UNSPECIFIED, View.MeasureSpec.UNSPECIFIED);
                    int[] size = bubbleSize.get(i);
                    size[0] = b.getMeasuredWidth();
                    size[1] = b.getMeasuredHeight();
                }
            }
        }
        anyBubble = any;
        // 말풍선 글이 바뀌면 같은 overlay 좌표라도 한 번 더 배치한다.
        if (changed) lastOverlayLine = "";
    }

    private void place(TextView v, float x, float y) {
        v.setX(x);
        v.setY(y);
    }

    /**
     * 말풍선을 러스트가 준 이번 프레임 좌표로 옮긴다 — 60fps 프레임마다 불리므로
     *  · 띄울 말풍선이 하나도 없으면 즉시 빠져나가고
     *  · 새 overlay 문자열이 왔을 때만 숫자를 읽고(문자열 split 없이 훑는다)
     *  · 화면에 보이는 말풍선만 다시 놓는다.
     */
    private void positionLabels() {
        if (world == null || observer || labelsLayer.getVisibility() != View.VISIBLE) return;
        int w = root.getWidth();
        int h = root.getHeight();
        if (w <= 0 || h <= 0) return;
        if (glue == null) return;
        if (!anyBubble) return;
        String line = glue.overlay();
        if (line == null || line.isEmpty()) return;
        if (line.equals(lastOverlayLine) && w == lastOverlayW && h == lastOverlayH) return;
        lastOverlayLine = line;
        lastOverlayW = w;
        lastOverlayH = h;
        int n = world.pets.size();
        if (ovX.length < n) { ovX = new int[n]; ovY = new int[n]; }
        int pos = 0, idx = 0;
        while (idx < n) {
            int sp = line.indexOf(' ', pos);
            int end = sp < 0 ? line.length() : sp;
            ovX[idx] = Integer.MIN_VALUE;
            if (end - pos >= 3) {
                int comma = line.indexOf(',', pos);
                if (comma > pos && comma < end) {
                    try {
                        ovX[idx] = Math.round(Float.parseFloat(line.substring(pos, comma)));
                        ovY[idx] = Math.round(Float.parseFloat(line.substring(comma + 1, end)));
                    } catch (NumberFormatException ignored) {
                        ovX[idx] = Integer.MIN_VALUE;
                    }
                }
            }
            idx++;
            if (sp < 0) break;
            pos = sp + 1;
        }
        for (int i = idx; i < n; i++) ovX[i] = Integer.MIN_VALUE;
        int lh = dp(22);
        int minY = Math.max(dp(46), bubbleMinY)
                + (chromeText != null && chromeText.getVisibility() == View.VISIBLE ? dp(18) : 0);
        int sz = Math.min(n, bubbles.size());
        for (int i = 0; i < sz; i++) {
            TextView b = bubbles.get(i);
            String text = i < bubbleText.size() ? bubbleText.get(i) : "";
            int px = ovX[i], py = ovY[i];
            if (text.isEmpty() || px == Integer.MIN_VALUE
                    || px < -60 || py < -60 || px > w + 60 || py > h + 60) {
                if (b.getVisibility() == View.VISIBLE) b.setVisibility(View.GONE);
                continue;
            }
            int[] bs = bubbleSize.get(i);
            int bw = bs[0] == 0 ? b.getMeasuredWidth() : bs[0];
            int bh = bs[1] == 0 ? b.getMeasuredHeight() : bs[1];
            if (b.getVisibility() != View.VISIBLE) b.setVisibility(View.VISIBLE);
            float bx = Math.max(dp(6), Math.min(w - bw - dp(6), px - bw * 0.5f));
            float by = Math.max(minY, py - dp(18) - lh - bh - dp(4));
            b.setX(bx);
            b.setY(by);
        }
    }

    private long handleSafe() {
        return ctx instanceof MainActivity ? ((MainActivity) ctx).handleValue() : 0L;
    }

    /** 이름표·말풍선을 매 프레임 따라가게 한다. */
    private void startFrameSync() {
        if (frameSyncOn) return;
        frameSyncOn = true;
        Choreographer.getInstance().postFrameCallback(frameSync);
    }

    public void setChrome(String line) {
        if (line == null || line.isEmpty()) { chromeText.setVisibility(View.GONE); return; }
        chromeLine = line;
        refreshChrome();
    }

    /** 요약 줄 표시 여부 — 전체 화면·관찰자·건물 실내에서는 감춘다. 문구가 같으면 setText 도 하지 않는다. */
    private void refreshChrome() {
        if (chromeText == null) return;
        boolean show = !full && !observer && !inBuilding() && !chromeLine.isEmpty();
        if (!show) { chromeText.setVisibility(View.GONE); return; }
        if (!chromeLine.contentEquals(chromeText.getText())) chromeText.setText(chromeLine);
        chromeText.setVisibility(View.VISIBLE);
    }

    public void setServiceOn(boolean on) {
        serviceOn = on;
        if (world != null) {
            chipText.setText(VillageCalendar.label(world.clock) + (on ? " · 24h" : ""));
        } else {
            chipText.setText("러스트 펫 · 마을" + (on ? " · 24h" : ""));
        }
    }

    public void toast(String text) {
        if (text == null || text.isEmpty()) return;
        toast.setText(text);
        toast.setVisibility(View.VISIBLE);
        toast.animate().cancel();
        toast.setAlpha(1f);
        ui.postDelayed(() -> toast.animate().alpha(0f).setDuration(400).withEndAction(() -> {
            toast.setVisibility(View.GONE);
            toast.setAlpha(1f);
        }), 2200);
    }

    public void heardText(String text) {
        if (text != null) input.setText(text);
    }

    public void partialText(String text) {
        if (text != null) input.setHint(text + " …");
    }

    public void setMicState(boolean on) {
        micButton.setText(on ? "듣는 중…" : "말하기");
        micButton.setBackground(ripplePill(on ? 0xFFE85C6A : 0xFF4E86E8, dp(14), 0x55FFFFFF));
    }

    public void setListening(boolean on) {
        listening = on;
        setMicState(on);
    }

    public boolean isListening() {
        return listening;
    }

    /**
     * 전체 화면 — 위·아래 바를 감추고 3D 만 남긴다.
     *
     * 규칙(사용자 지시): 기본 화면에서는 두 바가 **항상** 보인다(저절로 숨지 않는다).
     * 전체 화면 버튼을 눌렀을 때만 사라지고, 다시 누르면 돌아온다. 시점(카메라)은 그대로 두며,
     * 앱을 다시 열면 언제나 기본(꺼짐)으로 시작한다.
     */
    public void setFullscreen(boolean on) {
        if (full == on) return;
        full = on;
        int vis = on ? View.GONE : View.VISIBLE;
        topBar.setVisibility(vis);
        bottomBar.setVisibility(vis);
        if (on) hidePanels();
        refreshChrome();
        if (eyeBar != null) {
            if (on) eyeBar.setVisibility(View.GONE);
            else refreshEyeBar();
        }
        if (buildingBar != null) {
            if (on) buildingBar.setVisibility(View.GONE);
            else if (inBuilding()) buildingBar.setVisibility(View.VISIBLE);
        }
        if (fullExit != null) fullExit.setVisibility(on ? View.VISIBLE : View.GONE);
        host.onObserver(on);
    }

    public boolean isFullscreen() {
        return full;
    }

    /** 관찰자 모드(예전 이름) — 이제 전체 화면과 같다. */
    public void setObserver(boolean on) {
        if (observer == on) return;
        observer = on;
        int vis = on ? View.GONE : View.VISIBLE;
        topBar.setVisibility(vis);
        bottomBar.setVisibility(vis);
        labelsLayer.setVisibility(vis);
        lastOverlayLine = "";
        if (on) hidePanels();
        refreshChrome();
        if (eyeBar != null) eyeBar.setVisibility(View.GONE);
        if (buildingBar != null) buildingBar.setVisibility(View.GONE);
        if (!on) {
            refreshEyeBar();
            if (inBuilding()) buildingBar.setVisibility(View.VISIBLE);
        }
        host.onObserver(on);
    }

    public boolean isObserver() {
        return observer;
    }

    public int selected() {
        return selected;
    }

    public void select(int index) {
        selected = Math.max(0, Math.min(index, world == null ? 0 : world.pets.size() - 1));
        refreshBubbleText();
    }

    /**
     * 3D 화면·이름표에서 로봇을 골랐다.
     * <p>1인칭(로봇 눈높이) 중에는 빈 곳을 탭하면 1인칭에서 나가고, 다른 로봇을 탭하면 그 로봇의 눈으로 옮긴다.</p>
     */
    public void onPick(int petId) {
        if (observer) {
            // 관찰자 모드에서는 화면 아무 곳이나 탭하면 조용히 돌아온다.
            setObserver(false);
            return;
        }
        // 건물 실내 — 안에 있는 로봇을 탭하면 그 로봇이 골라진다(빈 곳은 그냥 둔다).
        if (inBuilding()) {
            if (petId >= 0 && petId != selected) {
                selected = petId;
                refreshBubbleText();
                host.onSelect(petId);
            }
            return;
        }
        if (eyeOn()) {
            if (petId < 0) {
                exitEye();
                return;
            }
            if (petId != selected) {
                selected = petId;
                host.onSelect(petId);
                if (glue != null) glue.setEye(petId);
                refreshBubbleText();
                refreshEyeBar();
                return;
            }
            // 자기 자신(지금 보고 있는 로봇)을 탭해도 나간다.
            exitEye();
            return;
        }
        if (petId < 0) return;
        selected = petId;
        refreshBubbleText();
        host.onSelect(petId);
    }

    /** 뒤로 가기 — 열린 패널/건물 실내/관찰자 모드를 먼저 닫는다. */
    public boolean back() {
        if (full) {
            setFullscreen(false);
            return true;
        }
        if (observer) {
            setObserver(false);
            return true;
        }
        if (panelAsset.getVisibility() == View.VISIBLE || panelLedger.getVisibility() == View.VISIBLE
                || panelInfo.getVisibility() == View.VISIBLE || panelGarage.getVisibility() == View.VISIBLE
                || panelTune.getVisibility() == View.VISIBLE) {
            hidePanels();
            return true;
        }
        if (inBuilding()) {
            exitBuilding();
            return true;
        }
        if (eyeOn()) {
            if (glue != null) glue.setEye(-1);
            refreshEyeBar();
            toast("마을 시점으로 돌아왔어요");
            return true;
        }
        return false;
    }

    private void sendBar() {
        String text = input.getText() == null ? "" : input.getText().toString().trim();
        if (text.isEmpty()) return;
        input.setText("");
        host.onSay(text);
    }

    private void hidePanels() {
        panelAsset.setVisibility(View.GONE);
        panelLedger.setVisibility(View.GONE);
        panelInfo.setVisibility(View.GONE);
        panelGarage.setVisibility(View.GONE);
        panelTune.setVisibility(View.GONE);
    }

    private void togglePanel(View panel) {
        boolean was = panel.getVisibility() == View.VISIBLE;
        hidePanels();
        if (was) return;
        panel.setVisibility(View.VISIBLE);
        if (panel == panelAsset) refreshAsset();
        else if (panel == panelLedger) refreshLedger();
        else if (panel == panelInfo) refreshInfo();
        else if (panel == panelGarage) refreshGarage();
        else if (panel == panelTune) refreshTune();
    }

    private void toggleEyeView() {
        if (glue == null) return;
        if (inBuilding()) exitBuilding();
        int now = glue.eyePet();
        if (now >= 0) {
            glue.setEye(-1);
            refreshEyeBar();
            toast("마을 시점으로 돌아왔어요");
        } else {
            glue.setEye(selected);
            refreshEyeBar();
            WorldPet p = world == null ? null : world.pet(selected);
            toast((p == null ? "로봇" : p.name) + "의 눈으로 보는 중 — 끌어서 둘러보세요");
        }
    }

    private void villageView() {
        if (glue != null) {
            glue.setEye(-1);
            glue.exitBuilding();
            glue.home();
        }
        buildingIndex = -1;
        if (buildingBar != null) buildingBar.setVisibility(View.GONE);
        setObserver(false);
        hidePanels();
        refreshEyeBar();
        toast("마을 전체를 봅니다");
    }

    private void refreshAsset() {
        if (world == null || assetBody == null) return;
        StringBuilder b = new StringBuilder();
        b.append(world.economyLine()).append("\n\n");
        List<String> rows = world.assetTable();
        for (String r : rows) b.append("· ").append(r).append('\n');
        b.append('\n').append("행복도 ").append(Math.round(world.happiness * 100)).append("%")
                .append(" · 일하는 중 ").append(world.workCount)
                .append(" · 노는 중 ").append(world.playCount);
        assetBody.setText(b.toString());
    }

    private void refreshLedger() {
        if (world == null || ledgerBody == null) return;
        for (TextView b : ledgerTabs) b.setBackground(pill(0xFFF0EDF6, dp(14)));
        String[] names = {"요약", "큰 거래·경기", "로봇 지갑"};
        for (int i = 0; i < ledgerTabs.size(); i++) {
            String key = i == 0 ? "sum" : i == 1 ? "big" : "wallet";
            if (key.equals(ledgerTab)) ledgerTabs.get(i).setBackground(pill(0xFFFFE3A6, dp(14)));
            ledgerTabs.get(i).setText(names[i]);
        }
        StringBuilder b = new StringBuilder();
        if (world.wealthAlert) {
            b.append(String.format(java.util.Locale.KOREA,
                    "⚠️ 자산 격차 10배 초과 · 경제 점검 필요 (상위10%%/하위10%% %.1f× · 최고/최저 %.1f×)\n\n",
                    world.wealthRatioTop10Bot10, world.wealthRatioMaxMin));
        }
        List<String> rows;
        if ("big".equals(ledgerTab)) rows = world.bigRows();
        else if ("wallet".equals(ledgerTab)) rows = world.walletRows();
        else rows = world.summaryRows();
        for (String r : rows) b.append(r).append('\n');
        if (world.ceremony != null) b.append('\n').append(world.ceremony.line());
        if (world.race != null) b.append('\n').append(world.race.line());
        if (world.grand != null) b.append('\n').append(world.grand.line());
        ledgerBody.setText(b.toString());
    }

    private void showInfo() {
        panelInfo.setVisibility(View.VISIBLE);
        refreshInfo();
    }

    private void refreshInfo() {
        if (world == null || infoBody == null) return;
        WorldPet p = world.pet(selected);
        if (p == null) {
            infoBody.setText("로봇이 아직 없어요");
            return;
        }
        StringBuilder b = new StringBuilder();
        b.append(p.name).append(" · ").append(p.personality)
                .append(p.roleLabel().isEmpty() ? "" : " · " + p.roleLabel()).append('\n');
        if (p.tendency != null && !p.tendency.isEmpty()) {
            b.append("🎭 ").append(p.tendency);
            if (p.tendencyTag != null && !p.tendencyTag.isEmpty()) b.append(" — ").append(p.tendencyTag);
            b.append('\n');
        }
        b.append(p.hint).append("\n");
        if (p.say != null && !p.say.isEmpty()) b.append("💬 \"").append(p.say).append("\"\n");
        // v5.9.6 — 지능·소문·GTP (선택 로봇 6차원 · 최근 배운 말 · 마을 통계)
        WorldSnapshot.SelectedMind sm = world.selectedMind;
        b.append("\n🧠 IQ ").append(sm.iq).append(" · 아는 말 ").append(sm.known).append("/").append(sm.capacity).append('\n');
        for (WorldSnapshot.MindDim d : sm.dims) {
            b.append(String.format(java.util.Locale.KOREA, "· %s %d%% (재능 %d%%)\n", d.name,
                    Math.round(d.cur * 100), Math.round(d.talent * 100)));
        }
        if (!sm.recentLearned.isEmpty()) {
            b.append("💬 최근 배운 말: ");
            for (int i = 0; i < sm.recentLearned.size() && i < 5; i++) {
                if (i > 0) b.append(" / ");
                b.append('"').append(sm.recentLearned.get(i)).append('"');
            }
            b.append('\n');
        }
        b.append(String.format(java.util.Locale.KOREA,
                "🏘 마을 평균 IQ %.1f · 아는 말 %.1f · 배움 %d · 소문 %d · GTP 대기 %d · 교육 Lv.%d (%s)\n",
                world.mindAvgIq, world.mindAvgKnown, world.learnedTotal, world.rumorTotal,
                world.gtpQueue, world.eduLevel, WorldPet.won(world.eduInvested)));
        b.append('\n');
        b.append(p.inventoryText()).append("\n\n");
        b.append("—— 최근 장부 ——\n");
        if (p.ledger.isEmpty()) b.append("아직 거래가 없어요\n");
        for (WorldPet.Deal d : p.ledger) {
            String sign = d.amount >= 0 ? "+" : "-";
            b.append("· ").append(d.item).append("  ").append(sign).append(WorldPet.won(Math.abs(d.amount)))
                    .append("  (").append(WorldPet.kindLabel(d.kind)).append(")")
                    .append("  잔고 ").append(WorldPet.won(d.balance)).append('\n');
        }
        infoBody.setText(b.toString());
    }

    private void refreshGarage() {
        if (world == null || garageBody == null) return;
        StringBuilder b = new StringBuilder();
        b.append("🏭 협동조합 공장 — 로봇들이 만드는 물건\n");
        for (WorldSnapshot.FactoryItem f : world.factoryItems) {
            b.append("· ").append(f.name).append("  재고 ").append(f.stock)
                    .append(" · 생산 ").append(f.made).append(" · 사용 ").append(f.used).append('\n');
        }
        b.append("· 공장 금고 ").append(WorldPet.won(world.factoryVault))
                .append(" · 생산 누계 ").append(WorldPet.won(world.factoryProduction)).append("\n\n");
        b.append("🚗 로봇별 차고 상태\n");
        for (WorldPet p : world.pets) {
            b.append("· ").append(p.name).append("  ").append(p.car == 0 ? "걸어 다님" : p.carName)
                    .append("  모터 ").append(p.motor).append(" · 타이어 ").append(p.tires)
                    .append("  로봇부품 ").append(p.parts).append("  지능 Lv.").append(p.skillLevel).append('\n');
        }
        b.append("\n🛠 수리소는 로봇 정비(🧰)와 부품·차량 튜닝(⚙)을 모두 맡습니다.");
        garageBody.setText(b.toString());
    }

    public void destroy() {
        if (frameSyncOn) {
            Choreographer.getInstance().removeFrameCallback(frameSync);
            frameSyncOn = false;
        }
        ui.removeCallbacksAndMessages(null);
    }
}
