package com.hsh88888.rustpet;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.*;
import java.util.Locale;

final class VillageCalendar {
    static int day(float seconds) { return (int)((seconds + 1800d) / 7200d); }
    static int minute(float seconds) { return ((int)(seconds / 5d) + 360) % 1440; }
    static String label(float seconds) {
        int m = minute(seconds);
        return String.format(Locale.KOREA, "%s %d일 %02d:%02d",
                m < 360 || m >= 1320 ? "🌙" : "☀", day(seconds)%28+1, m/60, m%60);
    }
    private static SharedPreferences diary(Context c) {
        return c.getSharedPreferences("village_diary", Context.MODE_PRIVATE);
    }
    private static String key(int d) { return "day"+(d%336); }

    static void recordCompact(Context c, float clock, String data) {
        int d = day(clock);
        diary(c).edit().putString(key(d), d + "," + data).apply();
    }

    static void record(Context c, WorldSnapshot w) {
        if (w == null || !w.ok || w.pets.isEmpty()) return;
        int d = day(w.clock);
        StringBuilder b = new StringBuilder().append(d).append(',').append(Math.round(w.happiness*100));
        for (WorldPet p : w.pets) {
            b.append(';').append(p.id).append(',').append(p.skillLevel).append(',')
             .append(Math.round(p.skill*100)).append(',').append(p.jobs).append(',')
             .append(p.house).append(',').append(p.wins);
        }
        SharedPreferences prefs = diary(c);
        String data = b.toString();
        if (!data.equals(prefs.getString(key(d), ""))) prefs.edit().putString(key(d),data).apply();
    }

    private final Activity ctx;
    private final WorldSnapshot world;
    private final int today;
    private final LinearLayout page;
    private final float density;
    private int dp(int n) { return Math.round(n*density); }
    private VillageCalendar(Activity c, WorldSnapshot w) {
        ctx=c; world=w; today=day(w.clock);
        density=c.getResources().getDisplayMetrics().density;
        page=new LinearLayout(c);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(16),dp(12),dp(16),dp(12));
        page.setBackgroundColor(0xfff8faf6);
    }
    static void show(Activity c, WorldSnapshot w, boolean on, Runnable toggle) {
        record(c,w);
        VillageCalendar cal = new VillageCalendar(c,w);
        ScrollView scroll=new ScrollView(c);
        scroll.addView(cal.page);
        cal.draw(cal.today);
        new AlertDialog.Builder(c).setView(scroll)
            .setNeutralButton(on ? "24시간 생활 끄기" : "24시간 생활 켜기",(dialog,id)->toggle.run())
            .setPositiveButton("닫기",null).show();
    }
    private TextView text(LinearLayout row,String value,int size,boolean cell) {
        TextView t=new TextView(ctx);
        t.setText(value);
        t.setTextSize(size);
        t.setTextColor(0xff214944);
        t.setPadding(0,dp(5),0,dp(5));
        if (cell) {
            t.setGravity(Gravity.CENTER);
            row.addView(t,new LinearLayout.LayoutParams(0,dp(38),1));
        } else row.addView(t);
        return t;
    }
    private LinearLayout row() {
        LinearLayout r=new LinearLayout(ctx);
        page.addView(r);
        return r;
    }
    private String[] entry(int d) {
        String data=diary(ctx).getString(key(d),"");
        return data.startsWith(d+",") ? data.split(";") : null;
    }
    private void draw(int selected) {
        page.removeAllViews();
        int start=selected/28*28;
        text(page,"로봇마을 달력   ·   "+label(world.clock)+"  (오늘)",16,false).setTypeface(Typeface.DEFAULT_BOLD);
        LinearLayout nav=row();
        if (start>0 && start>today-335) text(nav,"‹ 이전",14,true).setOnClickListener(v->draw(start-1));
        text(nav,(start/336+1)+"년 "+(start/28%12+1)+"월",16,true).setTypeface(Typeface.DEFAULT_BOLD);
        if (start+28<=today) text(nav,"다음 ›",14,true).setOnClickListener(v->draw(Math.min(today,start+28)));
        LinearLayout line=row();
        for (String name:new String[]{"월","화","수","목","금","토","일"}) text(line,name,13,true);
        for (int n=0;n<28;n++) {
            if (n%7==0) line=row();
            int d=start+n;
            TextView t=text(line,String.valueOf(n+1),14,true);
            if (d==selected || d==today) {
                GradientDrawable bg=new GradientDrawable();
                bg.setCornerRadius(dp(15));
                bg.setColor(d==selected ? 0xff12766a : 0xffffdfa1);
                t.setBackground(bg);
                if (d==selected) t.setTextColor(0xffffffff);
            } else if (entry(d)==null) t.setTextColor(0xff919b9a);
            if (d<=today) t.setOnClickListener(v->draw(d));
        }
        text(page,"현실 2시간 = 하루   ·   06시 아침   ·   20시 밤",12,false);
        String[] now=entry(selected), before=entry(selected-1);
        if (now==null) { text(page,"이날은 저장된 기록이 없어요.",14,false); return; }
        text(page,(selected%28+1)+"일 성장 일지   ·   행복도 "+now[0].split(",")[1]+"%",16,false)
            .setTypeface(Typeface.DEFAULT_BOLD);
        text(page,before==null ? "첫 기록부터 하루씩 비교할 수 있어요." : "괄호 안은 전날 기록과의 차이입니다.",12,false);
        for (int pass=0;pass<2;pass++) for (WorldPet p:world.pets) {
            if ((pass==0)!=(p.id==world.selected)) continue;
            int i=p.id+1;
            if (i>=now.length || !now[i].startsWith(p.id+",")) continue;
            String[] a=now[i].split(",");
            String[] b=before!=null && i<before.length && before[i].startsWith(p.id+",") ? before[i].split(",") : null;
            TextView heading=text(page,p.name+"   숙련 Lv."+a[1]+" · "+a[2]+"%"+delta(a,b,2,"%p"),15,false);
            heading.setTypeface(Typeface.DEFAULT_BOLD);
            text(page,"일 "+a[3]+"회"+delta(a,b,3,"")+"   집 "+a[4]+"단계"+delta(a,b,4,"")+"   우승 "+a[5]+"회"+delta(a,b,5,""),13,false);
            View rule=new View(ctx);
            rule.setBackgroundColor(0xffdbe6df);
            page.addView(rule,new LinearLayout.LayoutParams(-1,1));
        }
    }
    private static String delta(String[] a,String[] b,int i,String unit) {
        if (b==null) return "";
        int change=Integer.parseInt(a[i])-Integer.parseInt(b[i]);
        return change==0 ? "" : " ("+(change>0?"+":"")+change+unit+")";
    }
}
