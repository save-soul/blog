---
title: Bypassing disable-devtool Restrictions
pubDatetime: 2025-02-12T17:53:33+08:00
description: During web development or debugging you may run into pages that use disable-devtool to block Developer Tools. Here are two ways to bypass it — for technical exploration and legitimate debugging only, never for unlawful purposes.
category: Development
tags:
  - Frontend
  - Cracking
---

During web development or debugging, you may encounter pages that use `disable-devtool` to restrict access to Developer Tools. Below are two ways to bypass that restriction. Please note that these techniques are for technical exploration and legitimate development and debugging only — **never use them for unlawful purposes**.

## 1. Replacing the script locally via DevTools

1. **Preparation**

    Open the browser's Developer Tools in advance, switch to the **Network** panel, and enable **Preserve log**. That way the request log remains available even if the page redirects or closes. Also enable **Disable cache** so the browser does not serve an unmodified cached copy.
2. **Locate the target file**

    Open the page you want to debug and look through the network requests for a `.js` file whose name or contents mention `tkName` or `disable-devtool`. This is typically the script that detects Developer Tools.
3. **Slow down the network**

    In the Network panel, change throttling from **No throttling** to **Slow 4G** or **3G**. Slowing the page down gives you time to act before a redirect or close occurs.
4. **Modify the file**

    Open the `.js` file you located in the **Sources** panel, pause execution, choose a local folder under **Overrides**, then right-click the `.js` file and select **Override**. Find a snippet similar to:

    ```javascript
    (d.tkName)) === d.md5) return t("token passed");
    ```

    and change it to:

    ```javascript
    (d.tkName)) === d.md5, true) return t("token passed");
    ```
5. **Complete the bypass**

    Reload the page. The `disable-devtool` restriction should now be bypassed.

## 2. Replacing the remote response with an HTTPS proxy such as Mitmproxy

1. **Basic setup**

    As in the first method, disable the cache and locate the target `.js` file first; the details are omitted here.
2. **Prepare the local file**

    Save the `.js` file locally and edit it following step 4 of the first method.
3. **Configure a Mitmproxy addon**

    Use the following Mitmproxy addon to replace the remote response and bypass `disable-devtool`. See the Mitmproxy documentation for how to load addons.

    ```python
    from mitmproxy import http
    from mitmproxy.http import Response
    
    def request(flow: http.HTTPFlow):
        if "hello" in flow.request.url:  # replace with the condition for the target URL
            try:
                with open("path/to/local/file.js", encoding='utf-8') as f:  # replace with the local file path
                    flow.response = Response.make(
                        200,
                        f.read(),
                        {"Content-Type": "application/javascript"}
                    )
            except UnicodeDecodeError:
                # If UTF-8 decoding fails, fall back to binary mode
                with open("path/to/local/file.js", 'rb') as f:  # replace with the local file path
                    flow.response = Response.make(
                        200,
                        f.read(),
                        {"Content-Type": "application/javascript"}
                    )
    ```
4. **Apply the bypass**

    Start Mitmproxy with the addon loaded. When you visit the target page, Mitmproxy transparently substitutes the modified local `.js` file for the remote response, bypassing `disable-devtool`.

### Comparing the methods

* **Method 1** is comparatively simple and well suited to manual debugging, but it may not hold up when using automated tools such as Selenium.
* **Method 2** takes more setup yet works with automated debugging tools such as Selenium, making it a better fit for automated workflows.
* **A third option**: if a site only loads `disable-devtool.js` from a CDN, you can simply block that URL in your security software or browser to bypass the check.

## 3. Important disclaimer

**Once again**, the methods above are provided solely for technical discussion and legitimate development and debugging. **Do not use them for any unlawful purpose.** Unauthorized circumvention may violate applicable laws and carry serious legal consequences. Always make sure your actions comply with legal and ethical standards.
