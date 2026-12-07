
import { useEffect } from "react";
import { supabase } from "../lib/supabase";

const SAVE_INTERVAL = 30_000;
const HEARTBEAT_INTERVAL = 5_000;
const LEASE_DURATION = 15_000;
const LEASE_KEY = "cma-cat-study-time-owner";

type Lease = {
  owner: string;
  expiresAt: number;
};

export default function StudyTimeTracker() {
  useEffect(() => {
    let active = false;
    let userId: string | null = null;
    let lastTick = 0;
    let unsavedSeconds = 0;
    let saving = false;
    let heartbeat: number | undefined;
    let saveTimer: number | undefined;

    const owner = crypto.randomUUID();

    function readLease(): Lease | null {
      try {
        const value = localStorage.getItem(LEASE_KEY);
        return value ? (JSON.parse(value) as Lease) : null;
      } catch {
        return null;
      }
    }

    function ownsLease(): boolean {
      const lease = readLease();
      return lease?.owner === owner &&
        lease.expiresAt > Date.now();
    }

    function acquireLease(): boolean {
      const current = readLease();

      if (
        current &&
        current.owner !== owner &&
        current.expiresAt > Date.now()
      ) {
        return false;
      }

      localStorage.setItem(
        LEASE_KEY,
        JSON.stringify({
          owner,
          expiresAt: Date.now() + LEASE_DURATION,
        })
      );

      return ownsLease();
    }

    function renewLease() {
      if (!active) return;

      if (!ownsLease()) {
        stopTracking();
        return;
      }

      localStorage.setItem(
        LEASE_KEY,
        JSON.stringify({
          owner,
          expiresAt: Date.now() + LEASE_DURATION,
        })
      );
    }

    function stopTracking() {
      active = false;
      lastTick = 0;

      if (heartbeat !== undefined) {
        window.clearInterval(heartbeat);
        heartbeat = undefined;
      }

      if (saveTimer !== undefined) {
        window.clearInterval(saveTimer);
        saveTimer = undefined;
      }

      void saveTime();
      releaseLease();
    }

    function releaseLease() {
      if (ownsLease()) {
        localStorage.removeItem(LEASE_KEY);
      }
    }

    async function saveTime() {
      if (
        saving ||
        !userId ||
        unsavedSeconds < 1
      ) {
        return;
      }

      saving = true;

      const secondsToSave = unsavedSeconds;
      unsavedSeconds = 0;

      try {
        const { error } = await supabase.rpc(
          "record_daily_study_time",
          { p_study_seconds: secondsToSave }
        );

        if (error) {
          unsavedSeconds += secondsToSave;
          console.error("Study time save failed:", error);
        }
      } catch (error) {
        unsavedSeconds += secondsToSave;
        console.error("Study time save failed:", error);
      } finally {
        saving = false;
      }
    }

    function tick() {
      if (!active || !ownsLease()) {
        stopTracking();
        return;
      }

      const now = Date.now();

      if (lastTick > 0) {
        const elapsed = Math.floor((now - lastTick) / 1000);

        // Ignore long browser/device suspension gaps.
        if (elapsed > 0 && elapsed <= 10) {
          unsavedSeconds += elapsed;
        }
      }

      lastTick = now;
    }

    function startTracking() {
      if (
        active ||
        document.visibilityState !== "visible" ||
        !userId
      ) {
        return;
      }

      if (!acquireLease()) {
        return;
      }

      active = true;
      lastTick = Date.now();

      heartbeat = window.setInterval(() => {
        renewLease();
        tick();
      }, HEARTBEAT_INTERVAL);

      saveTimer = window.setInterval(() => {
        tick();
        void saveTime();
      }, SAVE_INTERVAL);
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") {
        if (active) tick();
        stopTracking();
      } else {
        startTracking();
      }
    }

    function handlePageHide() {
      if (active) tick();
      stopTracking();
    }

    async function initialise() {
      const { data, error } = await supabase.auth.getUser();

      if (error || !data.user) return;

      userId = data.user.id;

      startTracking();
    }

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    window.addEventListener("pagehide", handlePageHide);

    const { data: authListener } =
      supabase.auth.onAuthStateChange((_event, session) => {
        if (session?.user) {
          userId = session.user.id;
          startTracking();
        } else {
          stopTracking();
          userId = null;
        }
      });

    void initialise();

    return () => {
      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );

      window.removeEventListener("pagehide", handlePageHide);

      authListener.subscription.unsubscribe();

      if (active) tick();
      stopTracking();
    };
  }, []);

  return null;
}
