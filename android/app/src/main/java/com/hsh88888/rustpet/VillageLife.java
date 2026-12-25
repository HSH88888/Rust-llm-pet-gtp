package com.hsh88888.rustpet;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * 하나의 마을 시계와 하나의 세이브 — 앱(백그라운드 pet-world 스레드)과 24시간 서비스가
 * 같은 세션을 나눠 쓴다. 세션·시계·저장은 이 클래스의 락 하나로 직렬화한다(러스트 쪽
 * 핸들도 자체 락을 가지지만, Java 쪽의 last/owners 를 두 스레드가 동시에 만지지 않게).
 */
final class VillageLife {
    private static final Object LOCK = new Object();
    private static long session, last;
    private static int owners;
    static volatile boolean visible, catchingUp;

    static long acquire(Context c) {
        synchronized (LOCK) {
            if (session == 0) {
                session = NativePet.nativeOpen(c.getFilesDir().getAbsolutePath());
                last = prefs(c).getLong("last_tick_wall", 0);
            }
            if (session != 0) owners++;
            return session;
        }
    }

    static void release() {
        synchronized (LOCK) {
            if (owners > 0) owners--;
            if (owners == 0) {
                NativePet.nativeClose(session);
                session = 0;
            }
        }
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("rust_pet_world", Context.MODE_PRIVATE);
    }

    static String advance(Context c, boolean resume) {
        return advance(c, resume, false);
    }

    static String advance(Context c, boolean resume, boolean quiet) {
        synchronized (LOCK) {
            if (session == 0) return "";
            long now = System.currentTimeMillis();
            long gap = last == 0 ? 0 : Math.max(0, Math.min(86400000L, now-last));
            if (resume && !PetWorldService.isEnabled(c)) gap = 0;
            // Bound one batch so touch and drawing stay responsive between batches.
            long batch = Math.min(300000L, gap);
            catchingUp = batch < gap;
            last = now - (gap - batch);
            if (quiet) return NativePet.nativeQuietTick(session, batch / 1000f);
            if (batch == 0) return NativePet.nativeWorld(session);
            return NativePet.nativeWorldTick(session, batch / 1000f);
        }
    }

    static void save(Context c, WorldSnapshot w) {
        synchronized (LOCK) {
            if (session == 0) return;
            if (NativePet.nativeWorldSave(session)) {
                prefs(c).edit().putLong("last_tick_wall", last).apply();
                VillageCalendar.record(c, w);
            }
        }
    }
}
