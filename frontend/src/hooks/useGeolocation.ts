import { useCallback, useRef, useState } from 'react';

export type GeoStatus = 'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable' | 'timeout' | 'unsupported';

export interface GeoCoords {
  lat: number;
  lng: number;
  accuracy?: number;
}

export interface GeoState {
  status: GeoStatus;
  coords: GeoCoords | null;
  message: string;
}

const ERROR_MESSAGES: Record<Exclude<GeoStatus, 'idle' | 'requesting' | 'granted' | 'unsupported'>, string> = {
  denied: 'Location permission was denied. No problem — choose your location manually and we will find celebrations around it.',
  unavailable: 'Your location is unavailable right now. Check that location services are on, or choose your location manually.',
  timeout: 'Finding your location took too long. Try again, or choose your location manually.',
};

/**
 * Wraps the browser Geolocation API with explicit permission/error states.
 * Location is only requested when `request()` is called (triggered by an explicit user action or Explore page).
 */
export function useGeolocation() {
  const [state, setState] = useState<GeoState>({ status: 'idle', coords: null, message: '' });
  const requestIdRef = useRef(0);

  const request = useCallback((): Promise<GeoCoords | null> => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator) || !navigator.geolocation) {
      setState({
        status: 'unsupported',
        coords: null,
        message: 'Your browser does not support location access. Choose your location manually instead.',
      });
      return Promise.resolve(null);
    }

    const requestId = ++requestIdRef.current;
    setState((previous) => ({ ...previous, status: 'requesting', message: '' }));

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (requestId !== requestIdRef.current) {
            resolve(null);
            return;
          }
          const coords: GeoCoords = {
            lat: Number(position.coords.latitude.toFixed(6)),
            lng: Number(position.coords.longitude.toFixed(6)),
            accuracy: position.coords.accuracy,
          };
          setState({ status: 'granted', coords, message: '' });
          resolve(coords);
        },
        (error) => {
          if (requestId !== requestIdRef.current) {
            resolve(null);
            return;
          }
          let status: 'denied' | 'unavailable' | 'timeout' = 'unavailable';
          if (error.code === 1) status = 'denied';
          else if (error.code === 3) status = 'timeout';
          setState({ status, coords: null, message: ERROR_MESSAGES[status] });
          resolve(null);
        },
        { enableHighAccuracy: false, timeout: 12_000, maximumAge: 5 * 60 * 1000 },
      );
    });
  }, []);

  const reset = useCallback(() => {
    requestIdRef.current += 1;
    setState({ status: 'idle', coords: null, message: '' });
  }, []);

  return { ...state, request, reset };
}
