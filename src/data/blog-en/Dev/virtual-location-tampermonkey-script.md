---
title: A Tampermonkey Script for Virtual Location
pubDatetime: 2025-06-21T23:47:00+08:00
description: In social apps, photo-sharing services, and other location-based platforms, using a virtual location keeps your real home, workplace, and frequent haunts private and reduces the risk of malicious tracking or exposure. This Tampermonkey script masks your location by overriding geolocation data.
category: Development
tags:
  - Virtual Location
  - Tampermonkey Scripts
  - Greasemonkey Scripts
  - Privacy Protection
---

## Why virtual location matters

In social apps, photo-sharing services, and other location-based platforms, using a virtual location avoids exposing where you live, work, or spend your time, lowering the risk of malicious tracking or unwanted disclosure of your movements.

## Implementation

```javascript
// ==UserScript==
// @name         Virtual Location
// @namespace    https://allok.dev/
// @version      1.0.0
// @description  Intercept and override geolocation data to protect privacy
// @author       Outsider
// @match        *://*/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function() {
    'use strict';

    // Default fake location configuration
    const DEFAULT_LOCATION = {
        latitude: 39.9042,
        longitude: 116.4074,
        accuracy: 10	// accuracy in meters
    };

    // Read location configuration from URL parameters
    function getLocationFromURL() {
        const urlParams = new URLSearchParams(window.location.search);

        // Check for latitude and longitude parameters
        const latitude = parseFloat(urlParams.get('latitude'));
        const longitude = parseFloat(urlParams.get('longitude'));
        const accuracy = parseFloat(urlParams.get('accuracy')) || DEFAULT_LOCATION.accuracy;

        // If valid coordinates are supplied, use them directly
        if (!isNaN(latitude) && !isNaN(longitude)) {
            return {
                latitude: latitude,
                longitude: longitude,
                accuracy: accuracy
            };
        }

        // Check whether location-guard is explicitly enabled
        const isEnabled = urlParams.get('location-guard') === 'true';
        if (isEnabled) {
            return DEFAULT_LOCATION;
        }

        return null;
    }

    // Decide whether location protection should be active
    function shouldProtectLocation() {
        // Check URL parameters first
        const urlLocation = getLocationFromURL();
        if (urlLocation) {
            return urlLocation;
        }

        // Check for explicit opt-out via URL parameter
        const urlParams = new URLSearchParams(window.location.search);
        const isDisabled = urlParams.get('location-guard') === 'false';

        if (isDisabled) {
            return null;
        }

        // Enabled by default, using the default location
        return DEFAULT_LOCATION;
    }

    // Create a synthetic Position object
    function createFakePosition(location) {
        return {
            coords: {
                latitude: location.latitude,
                longitude: location.longitude,
                altitude: null,
                accuracy: location.accuracy,
                altitudeAccuracy: null,
                heading: null,
                speed: null
            },
            timestamp: Date.now()
        };
    }

    // Intercept the Geolocation API
    function interceptGeolocation() {
        const fakeLocation = shouldProtectLocation();

        if (!fakeLocation) {
            // Protection not requested; keep the original behavior
            return;
        }

        // Run silently with no console output

        // Keep a reference to the original geolocation object
        const originalGeolocation = navigator.geolocation;

        // Create a synthetic geolocation object
        const fakeGeolocation = {
            getCurrentPosition: function(successCallback, errorCallback, options) {
                // Intercept getCurrentPosition

                if (typeof successCallback === 'function') {
                    // Simulate an asynchronous call
                    setTimeout(() => {
                        const fakePosition = createFakePosition(fakeLocation);
                        successCallback(fakePosition);
                    }, Math.random() * 100 + 50); // random 50-150ms delay to look natural
                }
            },

            watchPosition: function(successCallback, errorCallback, options) {
                // Intercept watchPosition

                if (typeof successCallback === 'function') {
                    // Return the fake position immediately
                    setTimeout(() => {
                        const fakePosition = createFakePosition(fakeLocation);
                        successCallback(fakePosition);
                    }, Math.random() * 100 + 50);
                }

                // Return a synthetic watchId
                return Math.floor(Math.random() * 1000000);
            },

            clearWatch: function(watchId) {
                // Intercept clearWatch
                // No-op, since there is no real watch
            }
        };

        // Multiple interception strategies for robustness
        try {
            // Strategy 1: replace navigator.geolocation directly
            Object.defineProperty(navigator, 'geolocation', {
                value: fakeGeolocation,
                writable: false,
                configurable: false
            });
        } catch (e) {
            // Could not replace navigator.geolocation directly
        }

        // Strategy 2: override the geolocation methods
        if (navigator.geolocation) {
            try {
                navigator.geolocation.getCurrentPosition = fakeGeolocation.getCurrentPosition;
                navigator.geolocation.watchPosition = fakeGeolocation.watchPosition;
                navigator.geolocation.clearWatch = fakeGeolocation.clearWatch;
            } catch (e) {
                // Could not override geolocation methods
            }
        }

        // Strategy 3: intercept the Permissions API as well
        if (navigator.permissions && navigator.permissions.query) {
            const originalQuery = navigator.permissions.query;
            navigator.permissions.query = function(permissionDesc) {
                if (permissionDesc.name === 'geolocation') {
                    // Intercept permission queries
                    return Promise.resolve({ state: 'granted' });
                }
                return originalQuery.call(this, permissionDesc);
            };
        }
    }

    // Intercept before the page loads
    interceptGeolocation();
})();
```

## Notes

- The script must run before page load (`@run-at document-start`).
- Coordinates supplied in URL parameters take the highest priority.
- Edit `DEFAULT_LOCATION` to change the default fake location.
- The script runs completely silently, with no output or prompts.
- URL parameter format: `?latitude=39.9042&longitude=116.4074&accuracy=5`. For front-end hash routes, use: `https://example.dev/?latitude=39.9042&longitude=116.4074&accuracy=5#/dev`.
- Adding `location-guard=false` to the URL disables virtual location.
