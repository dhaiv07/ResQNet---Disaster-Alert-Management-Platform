import { useCallback, useEffect, useRef, useState } from "react";
import { districtAt } from "../lib/geography";

export type DeviceFix = {
  latitude: number;
  longitude: number;
  accuracy: number;
  /** Jammu and Kashmir district containing the fix, or null outside the mapped districts. */
  district: string | null;
  at: number;
};

const toFix = ({ coords, timestamp }: GeolocationPosition): DeviceFix => ({
  latitude: coords.latitude,
  longitude: coords.longitude,
  accuracy: coords.accuracy,
  district: districtAt(coords.latitude, coords.longitude),
  at: timestamp || Date.now(),
});

/**
 * One-shot location request with clear status messages, followed by a
 * background watch so the map keeps the "you are here" marker current.
 */
export function useDeviceLocation() {
  const [fix, setFix] = useState<DeviceFix | null>(null);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const active = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const watch = useRef<number | null>(null);
  const invalidate = useCallback(() => {
    active.current++;
    clearTimeout(timer.current);
  }, []);
  const stopWatching = useCallback(() => {
    if (watch.current !== null) navigator.geolocation?.clearWatch(watch.current);
    watch.current = null;
  }, []);
  useEffect(
    () => () => {
      invalidate();
      stopWatching();
    },
    [invalidate, stopWatching],
  );
  const cancel = useCallback(() => {
    invalidate();
    setPending(false);
  }, [invalidate]);

  const follow = useCallback(() => {
    if (watch.current !== null || !navigator.geolocation) return;
    try {
      watch.current = navigator.geolocation.watchPosition(
        (p) => setFix(toFix(p)),
        () => stopWatching(),
        { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 },
      );
    } catch {
      watch.current = null;
    }
  }, [stopWatching]);

  const request = (onLocated: (fix: DeviceFix) => void, onFailed?: (message: string) => void) => {
    cancel();
    const id = active.current;
    if (!window.isSecureContext || !navigator.geolocation) {
      const message = window.isSecureContext
        ? "This browser does not provide device location. Choose a district below."
        : "Device location requires HTTPS or localhost. Choose a district below.";
      setStatus(message);
      onFailed?.(message);
      return;
    }
    setPending(true);
    setStatus("Requesting your device location…");
    const finish = (message: string, failed = false) => {
      if (active.current !== id) return false;
      cancel();
      setStatus(message);
      if (failed) onFailed?.(message);
      return true;
    };
    const timeout = "The location request timed out. Retry near a window or choose a district below.";
    // Some browsers leave the permission prompt pending beyond the API timeout.
    timer.current = setTimeout(() => finish(timeout, true), 18000);
    try {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (active.current !== id) return;
          const next = toFix(position);
          finish(
            next.district
              ? ""
              : `Your device reported ${next.latitude.toFixed(4)}, ${next.longitude.toFixed(4)} (±${Math.round(
                  next.accuracy,
                )} m), outside the mapped districts of Jammu and Kashmir. Your position is shown on the map; choose a district to filter.`,
          );
          setFix(next);
          onLocated(next);
          follow();
        },
        (error) =>
          finish(
            error.code === 1
              ? "Location access was denied. Allow location in your browser and device settings, retry, or choose a district below."
              : error.code === 3
                ? timeout
                : "Your device could not determine its location. Check device location services, retry, or choose a district below.",
            true,
          ),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
      );
    } catch {
      finish("This browser could not start the location request. Check location permissions or choose a district below.", true);
    }
  };
  return { fix, status, pending, request, cancel, stopWatching };
}
