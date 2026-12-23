package com.hsh88888.rustpet;

import android.content.Context;
import android.content.SharedPreferences;

/** Both lifecycle owners run on the main looper. Keep one clock and one native save. */
final class VillageLife {
    private static long session, last;
    private static int owners;
    static boolean visible, catchingUp;

    static long acquire(Context c) {
        if (session == 0) {
            session = NativePet.nativeOpen(c.getFilesDir().getAbsolutePath());
            last = prefs(c).getLong("last_tick_wall", 0);
        }
        if (session != 0) owners++;
        return session;
    }

    static void release() {
        if (--owners == 0) {
            NativePet.nativeClose(session);
            session = 0;
        }
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("rust_pet_world", Context.MODE_PRIVATE);
    }

    static String advance(Context c, boolean resume) {
        return advance(c, resume, false);
    }

    static String advance(Context c, boolean resume, boolean quiet) {
        long now = System.currentTimeMillis();
        long gap = last == 0 ? 0 : Math.max(0, Math.min(86400000L, now-last));
        if (resume && !PetWorldService.isEnabled(c)) gap = 0;
        // Bound main-looper work and leave time for Android to draw between batches.
        long batch = Math.min(300000L, gap);
        catchingUp = batch < gap;
        last = now - (gap - batch);
        if (quiet) return NativePet.nativeQuietTick(session, batch / 1000f);
        if (batch == 0) return NativePet.nativeWorld(session);
        return NativePet.nativeWorldTick(session, batch / 1000f);
    }

    static void save(Context c, WorldSnapshot w) {
        if (NativePet.nativeWorldSave(session)) {
            prefs(c).edit().putLong("last_tick_wall", last).apply();
            VillageCalendar.record(c, w);
        }
    }
}
