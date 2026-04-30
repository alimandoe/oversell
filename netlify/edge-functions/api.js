const TARGET_BASE = (Netlify.env.get("API_BASE_URL") || "").replace(/\/$/, "");

const STRIP_HEADERS = new Set([
  "host",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "forwarded",
  "via", // حذف هدر Via که نشان‌دهنده پروکسی است
  "x-nf-request-id",
  "x-nf-client-connection-ip",
  "x-real-ip",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-forwarded-port",
]);

export default async function handler(request) {
  if (!TARGET_BASE) {
    return new Response("Service Unavailable", { status: 503 });
  }

  try {
    const url = new URL(request.url);
    const targetUrl = TARGET_BASE + url.pathname + url.search;

    const headers = new Headers();

    // ۱. شبیه‌سازی یک مرورگر استاندارد در صورتی که کلاینت هدر ن فرستاده باشد
    const defaultUserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

    for (const [key, value] of request.headers) {
      const k = key.toLowerCase();

      // ۲. حذف تمام هدرهای اختصاصی Netlify که هویت پروکسی را فاش می‌کنند
      if (STRIP_HEADERS.has(k) || k.startsWith("x-nf-") || k.startsWith("x-netlify-")) {
        continue;
      }

      headers.set(k, value);
    }

    // ۳. اطمینان از وجود User-Agent معتبر
    if (!headers.has("user-agent")) {
      headers.set("user-agent", defaultUserAgent);
    }

    const method = request.method;
    const fetchOptions = {
      method,
      headers,
      redirect: "manual", // جلوگیری از تعقیب خودکار Redirectها توسط ورکر
    };

    if (method !== "GET" && method !== "HEAD") {
      fetchOptions.body = request.body;
    }

    const upstream = await fetch(targetUrl, fetchOptions);

    // ۴. پاکسازی هدرهای پاسخ برای جلوگیری از نشت اطلاعات مقصد
    const responseHeaders = new Headers();
    for (const [key, value] of upstream.headers) {
      const k = key.toLowerCase();
      if (k === "transfer-encoding" || k === "server" || k.startsWith("x-nf-")) {
        continue;
      }
      responseHeaders.set(key, value);
    }

    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    // ۵. پاسخ گنگ برای مبهم‌سازی خطا
    return new Response(null, { status: 500 });
  }
}