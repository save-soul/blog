---
title: "Cloudflare Worker Link Accelerator: How It Works and the Complete Code"
pubDatetime: 2026-01-02T22:00:00+08:00
description: A serverless link accelerator built on Cloudflare Workers to solve cross-origin restrictions when fetching network resources. Through intelligent proxying, it establishes a transparent connection between the user and the target server, automatically stripping cross-origin headers such as Origin and Referer for frictionless downloads. Its modular design includes a front-end UI, a proxy forwarding engine, and a security layer, supporting both a web interface and direct URL access. A built-in blacklist/whitelist and filename sanitization keep usage safe and compliant. Deployed on Cloudflare's global edge network, it offers zero maintenance, automatic scaling, and low latency worldwide — useful for legitimate resource acceleration, API proxying, and media retrieval, as well as for learning serverless architecture and HTTP handling.
category: Development
slug: cloudflare-worker-link-accelerator-principle-and-code
tags:
  - Cloudflare
  - Cloudflare Workers
  - Link Acceleration
  - File Download
---

## What is a link accelerator?

A link accelerator is a **serverless proxy service** built on Cloudflare Workers. It helps bypass cross-origin restrictions, speed up file downloads, and provides a clean user interface — particularly useful when a resource requires removing HTTP headers like `Origin` or `Referer`.

## How it works

### 1. Overall architecture

```
User request → Cloudflare Worker → Target server → Back to user
```

The tool acts as an intelligent intermediary, forwarding requests between the user and the target server while adjusting HTTP headers as needed.

### 2. Key functional modules

#### 2.1 Request interception
```javascript
addEventListener('fetch', event => {
  event.respondWith(handleRequest(event.request))
})
```
This is the standard Worker entry point, intercepting every request sent to the Worker.

#### 2.2 URL parsing
```
Sample input URL: https://your-worker.workers.dev/https://example.com/file.zip
Processing:
1. Parse the part after the Worker domain: /https://example.com/file.zip
2. Extract the real target URL: https://example.com/file.zip
3. Issue a request to the target URL
```

#### 2.3 Header rewriting
```javascript
// Special rule configuration
const specialCases = [
  {
    pattern: /.*/,  // match all domains
    rules: {
      "Origin": "DELETE",    // remove the Origin header
      "Referer": "DELETE"    // remove the Referer header
    }
  }
]
```
This configuration **automatically removes cross-origin restriction headers**, resolving CORS (Cross-Origin Resource Sharing) issues.

### 3. Security safeguards

#### 3.1 Blacklist
```javascript
// Blacklist configuration (supports regular expressions)
const blacklist = []

// Pre-compile blacklist patterns
const blacklistRegex = blacklist.map(item => {
  if (item.includes('.*')) {
    const pattern = item.replace(/\./g, '\\.').replace(/\*/g, '.*');
    return new RegExp(`^(.*\\.)?${pattern}$`);
  }
  // ... other matching logic
});
```
The blacklist supports several matching styles:
- Exact domain: `example.com`
- Wildcard: `*.example.com` → `.*\.example\.com`
- Path match: `example.com/restricted/*`

#### 3.2 Whitelist
The whitelist takes priority over the blacklist and can be used to define exceptions.

#### 3.3 Safe filename handling
```javascript
function getFilenameFromUrl(url) {
  // Extract a filename from the URL path or query parameters
  // Sanitize: strip illegal filename characters
  return decodeURIComponent(filename)
    .replace(/[<>:"/\\|?*]/g, '_')
    .trim() || 'download';
}
```

### 4. Content-type detection
The tool decides whether a response is a downloadable file based on:
- `Content-Type`: `application/*`, `audio/*`, `video/*`, `image/*`
- `Content-Disposition`: contains `attachment`
- Text content that is not HTML

### 5. Front-end interface
A responsive web UI supports:
- Direct URL input for downloads
- Invocation via URL parameters
- Mobile-friendly layout

## Complete code

```javascript
addEventListener('fetch', event => {
  event.respondWith(handleRequest(event.request))
})

// Special rule configuration
const specialCases = [
  {
    pattern: /.*/,
    rules: {
      "Origin": "DELETE",
      "Referer": "DELETE"
    }
  }
]

// Blacklist configuration
const blacklist = []

// Whitelist
const whitelist = []

// Minimal homepage HTML
const homepageHTML = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Link Accelerator</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; background: #f5f5f5; }
        .container { background: white; border-radius: 8px; padding: 30px; margin-top: 40px; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
        h1 { text-align: center; margin-bottom: 20px; font-size: 24px; color: #333; }
        .description { text-align: center; color: #666; margin-bottom: 30px; }
        .input-group { margin-bottom: 20px; }
        input[type="url"] { width: 100%; padding: 12px; border: 1px solid #ddd; border-radius: 4px; font-size: 16px; }
        input[type="url"]:focus { outline: none; border-color: #0066cc; }
        button { width: 100%; padding: 12px; border: none; border-radius: 4px; font-size: 16px; cursor: pointer; background: #0066cc; color: white; }
        button:hover { opacity: 0.9; }
        .info-box { background: #f8f9fa; padding: 15px; border-radius: 4px; border-left: 4px solid #0066cc; margin: 20px 0; }
        .info-box h3 { margin-bottom: 10px; font-size: 16px; }
        .usage { margin: 30px 0; }
        .usage h3 { margin-bottom: 10px; }
        code { background: #f8f9fa; padding: 2px 4px; border-radius: 3px; font-family: 'Monaco', 'Menlo', monospace; font-size: 14px; }
        .warning { background: #fff3cd; border: 1px solid #ffc107; padding: 15px; border-radius: 4px; margin: 20px 0; }
        .footer { text-align: center; color: #666; font-size: 14px; margin-top: 30px; }
    </style>
</head>
<body>
    <div class="container">
        <h1>Link Accelerator</h1>
        <p class="description">Strip cross-origin restrictions and speed up downloads</p>
        
        <div class="input-group">
            <input type="url" id="url-input" placeholder="https://example.com/file.zip" autocomplete="off">
        </div>
        
        <button onclick="downloadFile()">Start accelerated download</button>
        
        <div class="info-box">
            <h3>Features</h3>
            <p>• Removes Origin, Referer and other cross-origin restrictions</p>
            <p>• Preserves the original filename automatically</p>
            <p>• Supports HTTP/HTTPS links</p>
        </div>
        
        <div class="usage">
            <h3>How to use</h3>
            <p>1. Paste a link into the input box</p>
            <p>2. Click "Start accelerated download"</p>
            <p>3. Or append the target link directly to the URL:</p>
            <p><code>https://worker.workers.dev/https://example.com/file.zip</code></p>
        </div>
        
        <div class="warning">
            <p><strong>⚠️ Note:</strong> Do not use this to access unlawful or infringing content.</p>
        </div>
        
        <div class="footer">
            <p>© 2026 Link Accelerator</p>
        </div>
    </div>
    
    <script>
        function getWorkerUrl() { return window.location.origin + '/'; }
        
        function downloadFile() {
            const input = document.getElementById('url-input');
            const url = input.value.trim();
            if (!url) { alert('Please enter a link'); input.focus(); return; }
            if (!isValidUrl(url)) { alert('Please enter a valid link'); return; }
            
            const iframe = document.createElement('iframe');
            iframe.style.display = 'none';
            iframe.src = getWorkerUrl() + encodeURIComponent(url);
            document.body.appendChild(iframe);
            setTimeout(() => iframe.remove(), 10000);
        }
        
        function isValidUrl(string) {
            try { new URL(string); return true; } 
            catch (_) { return false; }
        }
        
        document.getElementById('url-input').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') downloadFile();
        });
        
        document.addEventListener('DOMContentLoaded', () => {
            document.getElementById('url-input').focus();
        });
    </script>
</body>
</html>`;

// Pre-compile blacklist regular expressions
const blacklistRegex = blacklist.map(item => {
  if (item.includes('.*')) {
    const pattern = item.replace(/\./g, '\\.').replace(/\*/g, '.*');
    return new RegExp(`^(.*\\.)?${pattern}$`);
  } else if (item.includes('/')) {
    const pattern = item.replace(/\./g, '\\.').replace(/\*/g, '.*');
    return item.startsWith('http') 
      ? new RegExp(`^${pattern}`)
      : new RegExp(`^https?://${pattern}`);
  } else {
    const pattern = item.replace(/\./g, '\\.');
    return new RegExp(`^(.*\\.)?${pattern}$`);
  }
});

// Extract a filename from the URL
function getFilenameFromUrl(url) {
  try {
    const urlObj = new URL(url);
    const pathname = urlObj.pathname;
    let filename = pathname.split('/').pop();
    
    if (!filename || !filename.includes('.')) {
      filename = 'download';
      const queryParams = ['filename', 'file', 'name', 'download'];
      for (const param of queryParams) {
        const value = urlObj.searchParams.get(param);
        if (value) { filename = value; break; }
      }
    }
    
    return decodeURIComponent(filename)
      .replace(/[<>:"/\\|?*]/g, '_')
      .trim() || 'download';
  } catch {
    return 'download';
  }
}

// Check whether a URL is blacklisted
function isBlacklisted(url) {
  const hostname = url.hostname;
  return blacklistRegex.some(regex => regex.test(hostname)) && 
         !whitelist.some(whiteItem => hostname === whiteItem || hostname.endsWith('.' + whiteItem));
}

// Apply special header rules
function handleSpecialCases(request) {
  for (const { pattern, rules } of specialCases) {
    if (pattern.test(new URL(request.url).hostname)) {
      for (const [key, value] of Object.entries(rules)) {
        if (value === "DELETE") {
          request.headers.delete(key);
        } else if (value !== "KEEP") {
          request.headers.set(key, value);
        }
      }
      break;
    }
  }
}

// Create common response headers
function createCommonHeaders(originalHeaders = {}) {
  const headers = new Headers({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    ...originalHeaders
  });
  return headers;
}

// Main request handler
async function handleRequest(request) {
  const url = new URL(request.url);
  
  // Handle the root path
  if (url.pathname === "/" || url.pathname === "/index.html") {
    return new Response(homepageHTML, {
      headers: {
        'Content-Type': 'text/html;charset=UTF-8',
        'Cache-Control': 'no-cache',
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  }
  
  try {
    // Extract the real URL
    const actualUrlStr = decodeURIComponent(url.pathname.slice(1) + url.search + url.hash);
    const actualUrl = new URL(actualUrlStr);
    
    // Check the blacklist
    if (isBlacklisted(actualUrl)) {
      return new Response(
        JSON.stringify({ error: "Access denied", message: "This domain is blacklisted" }),
        { 
          status: 403, 
          headers: createCommonHeaders({ 'Content-Type': 'application/json' })
        }
      );
    }
    
    // Build the rewritten request
    const modifiedRequest = new Request(actualUrl, {
      headers: request.headers,
      method: request.method,
      body: request.body,
      redirect: 'follow'
    });
    
    // Apply special rules
    handleSpecialCases(modifiedRequest);
    
    // Supply a default User-Agent
    if (!modifiedRequest.headers.has('User-Agent')) {
      modifiedRequest.headers.set('User-Agent', 
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
    }
    
    // Fetch the response
    const response = await fetch(modifiedRequest);
    
    // Determine whether the response is a downloadable file
    const contentType = response.headers.get('content-type') || '';
    const isDownloadable = 
      /^(application|audio|video|image)\//.test(contentType) ||
      (contentType.includes('text/') && !contentType.includes('text/html')) ||
      response.headers.get('content-disposition')?.includes('attachment');
    
    // Build response headers
    const responseHeaders = createCommonHeaders(response.headers);
    
    if (isDownloadable) {
      const filename = getFilenameFromUrl(actualUrlStr);
      const encodedFilename = encodeURIComponent(filename);
      responseHeaders.set('Content-Disposition', 
        `attachment; filename="${encodedFilename}"; filename*=UTF-8''${encodedFilename}`);
      responseHeaders.set('Cache-Control', 'public, max-age=86400');
    }
    
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders
    });
    
  } catch (error) {
    return new Response(
      JSON.stringify({ error: "Invalid URL", message: "Please enter a valid HTTP/HTTPS link" }),
      { 
        status: 400, 
        headers: createCommonHeaders({ 'Content-Type': 'application/json' })
      }
    );
  }
}
```

## Deployment

### 1. Prerequisites
- A Cloudflare account
- A custom domain (optional)
- Basic JavaScript knowledge

### 2. Create the Worker
1. Log in to the Cloudflare dashboard
2. Open **Workers & Pages**
3. Click **Create Worker**
4. Paste the complete code into the editor
5. Click **Deploy**

### 3. Configure a custom domain (optional)
1. In the Worker settings, open **Triggers**
2. Add a custom domain
3. Follow the prompts to configure DNS records

## Usage examples

### Option 1: Web interface
```
1. Visit your Worker domain
2. Enter the target URL
3. Click "Start accelerated download"
```

### Option 2: Direct invocation
```
https://your-worker.workers.dev/https://example.com/file.zip
https://your-worker.workers.dev/https://video.example.com/video.mp4
```

## Technical highlights

### 1. Serverless advantages
- **Zero maintenance**: no servers to manage
- **Automatic scaling**: scales with traffic
- **Global distribution**: runs on Cloudflare's edge network
- **Pay per use**: a generous free tier

### 2. Security design
- Input validation and URL parsing
- Blacklist / whitelist system
- Filename sanitization
- Safe HTTP header configuration
- Explicit error handling

### 3. Performance optimizations
- Request reuse
- Smart caching policy
- Streaming transfer
- Connection reuse

## Use cases

### 1. Faster file downloads
- Work around CDN restrictions
- Solve cross-origin download issues
- Preserve original filenames

### 2. Media access
- Proxy video / audio streams
- Retrieve images
- Access cross-origin assets

### 3. API proxying
- Bypass CORS restrictions
- Unified API gateway
- Request logging

## Caveats

### 1. Lawful use only
- Use only for lawful content
- Respect the target server's rules
- Comply with applicable laws and regulations

### 2. Platform limits
- Cloudflare Workers: 10 ms CPU time per request
- Memory limit: 128 MB
- Daily request limit: 100,000 / day (free plan)

### 3. Security recommendations
- Update the blacklist regularly
- Monitor usage logs
- Set rate limits
- Enable authentication if needed

## Possible extensions

### 1. Add caching
```javascript
// Add cache control to the response
responseHeaders.set('Cache-Control', 'public, max-age=3600');
```

### 2. Add authentication
```javascript
// Simple token check
const validTokens = ['your-secret-token'];
const token = request.headers.get('X-Auth-Token');
if (!validTokens.includes(token)) {
  return new Response('Unauthorized', { status: 401 });
}
```

### 3. Add logging
```javascript
// Record request metadata
console.log(JSON.stringify({
  timestamp: new Date().toISOString(),
  clientIP: request.headers.get('CF-Connecting-IP'),
  targetUrl: actualUrl.href,
  userAgent: request.headers.get('User-Agent')
}));
```

## Conclusion

This Cloudflare Worker link accelerator demonstrates a practical serverless proxy. It combines:

1. **An interactive front end** — a friendly UI for users
2. **Proxy forwarding** — the core request relay
3. **Security safeguards** — layered protection
4. **Intelligent handling** — automatic file-type detection and header setup

From it, developers can learn:
- Cloudflare Workers fundamentals
- HTTP request/response handling
- Solutions to cross-origin problems
- Serverless application architecture
- Web security best practices

Beyond immediate use, it also serves as a starting template for serverless proxy development that you can adapt and extend to your own needs.

---

*Note: when using a proxy, always respect the target site's terms of service and applicable laws. This tool is for technical learning and lawful use only.*
