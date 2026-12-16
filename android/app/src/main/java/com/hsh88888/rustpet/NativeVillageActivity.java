package com.hsh88888.rustpet;

import android.app.NativeActivity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.widget.*;
import org.json.*;
import android.graphics.Color;
import android.graphics.Typeface;

/** GTP game launcher. Rendering and simulation belong to the native Rust runtime.
 * The Java overlay only displays snapshots and sends bounded player commands. */
public final class NativeVillageActivity extends NativeActivity {
    static { System.loadLibrary("gtp_native"); }
    private static native String nativeStatus();
    private static native boolean nativeTeachIntent(int id,String label,String text,int first,int second);
    private static native boolean nativeControl(int kind,int value);
    private static native boolean nativeSpeak(int id,String text,int target);
    private final Handler timer=new Handler(Looper.getMainLooper());
    private TextView summary,detail;private Button pause;
    private JSONObject world=new JSONObject();private int selected=0;private boolean paused=false;
    private String lastNotice="";
    private final String[] emotions={"기쁨","설렘","사랑","감동","뿌듯함","고마움","응원","신남","장난","호기심","집중","평온","나른함","졸림","멍때림","배고픔","부끄러움","놀람","당황","어리둥절","안도","위로","미안함","시무룩","삐짐","억울함","질투","경계","투덜거림","지침"};
    private final Runnable poll=new Runnable(){public void run(){
        try{String raw=nativeStatus();if(raw!=null&&!raw.isEmpty()){
            JSONObject root=new JSONObject(raw);world=root.getJSONObject("world");paused=root.optBoolean("paused");
            pause.setText(paused?"재개":"정지");
            summary.setText("GTP WORLD  ·  "+world.optJSONArray("profiles").length()+" 주민  ·  "+String.format(java.util.Locale.US,"%.0f FPS",root.optDouble("fps",0))+"  ·  "+root.optInt("chunks")+" 청크");
            JSONObject r=profile();
            if(r!=null)detail.setText(r.optString("name")+"  |  "+goal(r.optString("goal"))+"  |  "+r.optString("mood_name")+"\n에너지 "+r.optInt("energy")+"%  ·  포만 "+r.optInt("hunger")+"%  ·  즐거움 "+r.optInt("fun")+"%\n"+r.optInt("credits")+" C  ·  기억 "+r.optInt("memories"));
            String n=root.optString("notice");if(!n.isEmpty()&&!n.equals(lastNotice))Toast.makeText(NativeVillageActivity.this,n,Toast.LENGTH_SHORT).show();lastNotice=n;
        }}catch(Exception ignored){}
        timer.postDelayed(this,350);
    }};
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        LinearLayout bar=new LinearLayout(this);bar.setOrientation(LinearLayout.VERTICAL);bar.setPadding(dp(12),dp(8),dp(12),dp(8));bar.setBackgroundColor(0xe615202b);
        summary=label("GTP WORLD · Rust 엔진 시작",15);summary.setTypeface(null,Typeface.BOLD);bar.addView(summary);
        detail=label("로봇 사회 준비 중",13);bar.addView(detail);
        LinearLayout row=new LinearLayout(this);
        add(row,"로봇",()->choose());add(row,"말하기",()->speak(false));add(row,"가르치기",()->teachMenu());add(row,"사회",()->society());add(row,"시설",()->facility());add(row,"이동",()->travel());bar.addView(row);
        FrameLayout.LayoutParams top=new FrameLayout.LayoutParams(-1,-2,Gravity.TOP);addContentView(bar,top);
        LinearLayout bottom=new LinearLayout(this);bottom.setPadding(dp(6),dp(5),dp(6),dp(5));bottom.setBackgroundColor(0xe615202b);
        add(bottom,"마을",()->control(0,0));add(bottom,"추적",()->control(1,selected));add(bottom,"회전",()->control(3,0));add(bottom,"＋",()->control(4,0));add(bottom,"－",()->control(5,0));pause=add(bottom,"정지",()->control(2,paused?0:1));
        addContentView(bottom,new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM));
    }
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private TextView label(String s,int size){TextView t=new TextView(this);t.setText(s);t.setTextColor(Color.WHITE);t.setTextSize(size);return t;}
    private Button add(LinearLayout row,String title,Runnable action){Button b=new Button(this);b.setText(title);b.setTextSize(12);b.setAllCaps(false);b.setMinWidth(0);b.setMinimumWidth(0);b.setPadding(0,0,0,0);b.setOnClickListener(v->action.run());row.addView(b,new LinearLayout.LayoutParams(0,dp(42),1));return b;}
    private void control(int k,int v){if(!nativeControl(k,v))Toast.makeText(this,"엔진 작업 중 · 다시 눌러주세요",Toast.LENGTH_SHORT).show();}
    private JSONObject profile(){JSONArray a=world.optJSONArray("profiles");return a==null?null:a.optJSONObject(selected);}
    private String goal(String g){switch(g){case "Rest":return "휴식";case "Work":return "생산";case "Trade":return "거래";case "Explore":return "탐험";case "Share":return "지식 공유";case "Eat":return "식사";case "Play":return "놀이";default:return g;}}
    private void choose(){
        JSONArray a=world.optJSONArray("profiles");if(a==null)return;String[] names=new String[a.length()];
        for(int i=0;i<a.length();i++){JSONObject r=a.optJSONObject(i);names[i]=r.optString("name")+" · "+goal(r.optString("goal"))+" · "+r.optInt("credits")+" C";}
        new AlertDialog.Builder(this).setTitle("로봇 주민").setItems(names,(d,i)->{selected=i;control(1,i);}).show();
    }
    private void teachMenu(){
        new AlertDialog.Builder(this).setTitle("AI 학습").setItems(new String[]{"감정 가르치기","새로운 의도 가르치기"},(d,i)->{if(i==0)speak(true);else teachIntent();}).show();
    }
    private void teachIntent(){
        if(profile()==null)return;final int id=selected;
        LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);panel.setPadding(dp(18),0,dp(18),0);
        EditText label=new EditText(this);label.setHint("의도 이름 (예: 날씨 질문)");panel.addView(label);
        EditText phrase=new EditText(this);phrase.setHint("예문 (예: 밥 먹고 놀자)");panel.addView(phrase);
        String[] goals={"행동 없음","휴식","생산","거래","탐험","공유","식사","놀이"};
        Spinner first=new Spinner(this),second=new Spinner(this);first.setAdapter(new ArrayAdapter<String>(this,android.R.layout.simple_spinner_dropdown_item,goals));second.setAdapter(new ArrayAdapter<String>(this,android.R.layout.simple_spinner_dropdown_item,goals));panel.addView(label("첫 번째 행동",12));panel.addView(first);panel.addView(label("두 번째 행동 (선택)",12));panel.addView(second);
        new AlertDialog.Builder(this).setTitle("새 의도 등록").setView(panel).setPositiveButton("등록",(d,w)->{
            if(!nativeTeachIntent(id,label.getText().toString(),phrase.getText().toString(),first.getSelectedItemPosition()-1,second.getSelectedItemPosition()-1))Toast.makeText(this,"입력 또는 AI 상태를 확인하세요",Toast.LENGTH_SHORT).show();
        }).setNegativeButton("취소",null).show();
    }
    private void speak(boolean teach){
        JSONObject p=profile();if(p==null)return;int id=selected;
        LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);panel.setPadding(dp(18),0,dp(18),0);
        EditText edit=new EditText(this);edit.setHint("로봇에게 한마디");panel.addView(edit);
        Spinner spinner=new Spinner(this);if(teach){spinner.setAdapter(new ArrayAdapter<String>(this,android.R.layout.simple_spinner_dropdown_item,emotions));panel.addView(spinner);}
        new AlertDialog.Builder(this).setTitle(p.optString("name")+(teach?"에게 가르치기":"에게 말하기")).setView(panel).setPositiveButton("전송",(d,w)->{
            String text=edit.getText().toString();if(!nativeSpeak(id,text,teach?spinner.getSelectedItemPosition()*4+1:-1))Toast.makeText(this,"입력 또는 AI 상태를 확인하세요",Toast.LENGTH_SHORT).show();
        }).setNegativeButton("취소",null).show();
    }
    private void travel(){
        if(profile()==null)return;
        new AlertDialog.Builder(this).setTitle("선택 로봇 이동 요청 · 셔틀 12 C (부족하면 도보)").setItems(new String[]{"동쪽 마을","서쪽 마을","남쪽 마을","북쪽 마을","회전목마 타기"},(d,i)->{if(i<4)control(8,selected*4+i);else control(9,selected);}).show();
    }
    private void facility(){
        new AlertDialog.Builder(this).setTitle("현재 마을 시설").setItems(new String[]{"카페 내부","공원과 놀이시설"},(d,i)->control(7,i)).show();
    }
    private void society(){
        JSONObject p=profile();StringBuilder b=new StringBuilder();
        b.append("사회 시간: ").append(world.optLong("tick")).append("\n전체 재산: ").append(world.optLong("credits")).append(" C\n시장: ").append(world.optInt("markets")).append("\n마을 방문: ").append(world.optLong("visits")).append("\n지식 공유: ").append(world.optLong("shares")).append("\n행동 경험: ").append(world.optLong("actions")).append("\n자기개선: ").append(world.optInt("training_accepted")).append("/").append(world.optInt("training_runs")).append("\n").append(world.optString("training_report"));
        if(p!=null){b.append("\n\n").append(p.optString("name")).append(" · 식사 ").append(p.optInt("meals")).append(" · 놀이 ").append(p.optInt("plays")).append(" · 셔틀 ").append(p.optInt("rides")).append(" · 전수받은 지식 ").append(p.optInt("knowledge_received")).append(" · 장기 경험 ").append(p.optLong("lifetime_memories")).append("\n의도 ").append(p.optInt("intent_count")).append("개 · 학습망 가중치 ").append(p.optInt("intent_parameters")).append("개 · 회전목마 ").append(p.optInt("carousel_rides")).append("회 · 최근 인식: ").append(p.optString("last_intent")).append("\n").append(p.optJSONArray("intent_labels")).append("\n기술 ").append(p.optJSONArray("skills"));JSONArray a=p.optJSONArray("recent");if(a!=null)for(int i=0;i<a.length();i++){JSONObject c=a.optJSONObject(i);b.append("\n").append(c.optString("text")).append(" → ").append(emotions[Math.max(0,Math.min(29,c.optInt("mood")/4))]);}}
        new AlertDialog.Builder(this).setTitle("GTP 사회와 AI").setMessage(b.toString()).setPositiveButton("닫기",null).setNeutralButton("자기개선", (d,w)->control(6,0)).show();
    }
    @Override protected void onResume(){super.onResume();timer.removeCallbacks(poll);timer.post(poll);}
    @Override protected void onPause(){timer.removeCallbacks(poll);super.onPause();}
}
