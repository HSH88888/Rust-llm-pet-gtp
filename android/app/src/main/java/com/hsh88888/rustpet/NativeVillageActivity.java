package com.hsh88888.rustpet;

import android.app.NativeActivity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/** Owns the same original Rust world while the native view is in the foreground.
 * MainActivity closes its session before opening this activity. No duplicate society
 * or second save writer is started here. Back restores the original full controls.
 */
public final class NativeVillageActivity extends NativeActivity {
    private final Handler timer=new Handler(Looper.getMainLooper());
    private long handle;
    private String json="";
    private TextView status;
    private final Runnable tick=new Runnable(){
        @Override public void run(){
            if(handle==0)return;
            try{publish(NativePet.nativeWorldTick(handle,0.5f));}catch(RuntimeException e){Log.e("GTPVillage","tick",e);}
            timer.postDelayed(this,500);
        }
    };
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        LinearLayout bar=new LinearLayout(this);bar.setOrientation(LinearLayout.VERTICAL);
        bar.setPadding(12,8,12,8);bar.setBackgroundColor(0xcc17242f);
        status=new TextView(this);status.setTextColor(0xffffffff);status.setText("기존 Rust 마을 연결 중");bar.addView(status);
        LinearLayout buttons=new LinearLayout(this);
        add(buttons,"기존 메뉴",()->finish());
        add(buttons,"로봇 선택",()->choose());
        add(buttons,"말하기",()->say());
        bar.addView(buttons);
        FrameLayout.LayoutParams lp=new FrameLayout.LayoutParams(-2,-2,Gravity.TOP|Gravity.CENTER_HORIZONTAL);
        addContentView(bar,lp);
    }
    private void add(LinearLayout row,String name,Runnable action){Button b=new Button(this);b.setText(name);b.setAllCaps(false);b.setOnClickListener(v->action.run());row.addView(b);}
    @Override protected void onResume(){
        super.onResume();
        PetWorldService.claimForeground();
        if(!NativePet.load()){finish();return;}
        if(handle==0)handle=NativePet.nativeOpen(getFilesDir().getAbsolutePath());
        if(handle==0){finish();return;}
        publish(NativePet.nativeWorld(handle));timer.removeCallbacks(tick);timer.postDelayed(tick,500);
    }
    @Override protected void onPause(){
        timer.removeCallbacks(tick);
        if(handle!=0){NativePet.nativeWorldSave(handle);NativePet.nativeClose(handle);handle=0;}
        getSharedPreferences("rust_pet_world",MODE_PRIVATE).edit().putLong("last_tick_wall",System.currentTimeMillis()).apply();
        if(!isFinishing()){
            PetWorldService.releaseForeground();
            if(PetWorldService.isEnabled(this))try{startForegroundService(new android.content.Intent(this,PetWorldService.class).setAction(PetWorldService.ACTION_RESUME));}catch(RuntimeException e){Log.w("GTPVillage","background resume",e);}
        }
        super.onPause();
    }
    private void publish(String next){
        if(next==null||next.isEmpty())return;
        try{
            JSONObject w=new JSONObject(next);JSONArray pets=w.getJSONArray("pets");
            File tmp=new File(getFilesDir(),"legacy-live.tmp"),dst=new File(getFilesDir(),"legacy-live.json");
            try(FileOutputStream f=new FileOutputStream(tmp)){f.write(next.getBytes(StandardCharsets.UTF_8));}
            if(!tmp.renameTo(dst))throw new java.io.IOException("snapshot rename");
            json=next;
            int selected=w.optInt("selected",0);
            JSONObject pet=pets.optJSONObject(selected);
            status.setText("기존 마을 "+pets.length()+"마리"+(pet==null?"":" · "+pet.optString("name")+" · "+pet.optLong("money")+"원"));
        }catch(Exception e){Log.e("GTPVillage","snapshot",e);}
    }
    private void choose(){
        try{
            JSONArray a=new JSONObject(json).getJSONArray("pets");String[] names=new String[a.length()];
            for(int i=0;i<names.length;i++)names[i]=a.getJSONObject(i).optString("name");
            new AlertDialog.Builder(this).setTitle("기존 로봇 선택").setItems(names,(dialog,i)->{
                if(handle!=0)publish(NativePet.nativeWorldSelect(handle,i));
            }).show();
        }catch(Exception e){Log.e("GTPVillage","select",e);}
    }
    private void say(){
        EditText edit=new EditText(this);
        new AlertDialog.Builder(this).setTitle("기존 AI에게 말하기").setView(edit).setPositiveButton("보내기",(dialog,which)->{
            if(handle!=0&&!edit.getText().toString().trim().isEmpty())publish(NativePet.nativeWorldSay(handle,edit.getText().toString().trim()));
        }).setNegativeButton("취소",null).show();
    }
}
