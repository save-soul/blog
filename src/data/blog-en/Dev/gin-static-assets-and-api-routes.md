---
title: Avoiding Route Conflicts Between Static Assets and API Routes in Gin
pubDatetime: 2025-02-11T14:02:06+8:00
description: A practical middleware pattern for serving static files alongside /api routes in Gin without route conflicts.
category: Development
tags:
  - Go
  - Gin
  - Web
---

Normally, the following code fails to compile:

```go
api := engine.Group("/api")
{
    api.GET("/hello", func(ctx *gin.Context) {
        // omitted
    })
}
ser.Static("/","/static")
```

The reason is a route conflict. You can resolve it with the approach below.

<!-- more -->

```go
func routeSplitMiddleware() gin.HandlerFunc {
    return func(ctx *gin.Context) {
        if strings.HasPrefix(ctx.Request.URL.Path, "/api") {
            ctx.Next()
            return
        }
        if _, err := os.Stat(config.GlobalConfig.Static.Dir + ctx.Request.URL.Path); os.IsNotExist(err) {
            ctx.File("./static/404.html")
            ctx.Abort()
            return
        }
        ctx.File("./static" + ctx.Request.URL.Path)
        ctx.Abort()
    }
}
```

```go
engine.Use(routeSplitMiddleware())
// API route group
api := engine.Group("/api")
{
    api.GET("/hello", func(ctx *gin.Context) {
        // omitted
    })
}

// Handle API 404s
engine.NoRoute(func(c *gin.Context) {
    c.JSON(http.StatusNotFound, gin.H{"error": "404"})
})
```

The `routeSplitMiddleware` serves static assets for any request that does not start with `/api`; when the requested file does not exist, it falls back to `404.html`. Requests whose path begins with `/api` continue to the API routes, and an unmatched API route returns a JSON 404 response.

That resolves the conflict between static assets and API routes in Gin.
