"use client";

import { useEffect, useState } from "react";

type Session = {
  role: string;
  authenticated: boolean;
  user: { name: string; kind: string } | null;
};

export function StudentIdentity() {
  const [session, setSession] = useState<Session | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let controller: AbortController | undefined;

    async function refresh() {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      try {
        const response = await fetch("/api/platform-session", {
          credentials: "same-origin",
          cache: "no-store",
          signal: request.signal,
        });
        if (!response.ok) throw new Error("身份查询失败");
        const next: Session = await response.json();
        if (active && !request.signal.aborted) {
          setSession(next);
          setFailed(false);
        }
      } catch {
        if (active && !request.signal.aborted) setFailed(true);
      }
    }

    function onMessage(event: MessageEvent) {
      if (event.source !== window.parent) return;
      if (event.data?.type === "rdfz:lesson-identity-changed") void refresh();
    }

    function onVisible() {
      if (document.visibilityState === "visible") void refresh();
    }

    void refresh();
    window.addEventListener("message", onMessage);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      controller?.abort();
      window.removeEventListener("message", onMessage);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const status = failed
    ? "身份暂不可用，可继续使用实验。"
    : session?.authenticated
      ? `已登录：${session.user?.name || "平台用户"}${session.user?.kind === "guest" ? "（访客）" : ""}`
      : session?.role === "local"
        ? "本地开发模式，可直接使用实验。"
        : "未登录也可使用全部实验。";

  return (
    <section aria-label="平台身份" className="mx-auto mt-3 flex w-[min(1280px,calc(100vw-20px))] flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/70 bg-white/80 px-5 py-3">
      <div>
        <p role="status" className="text-sm">{status}</p>
        <p className="mt-1 text-sm text-[var(--muted)]">
          实验参数仅在当前页面内存中使用，不提交学习记录；刷新后重置。匿名操作不会在登录后自动认领。
        </p>
      </div>
      <button
        type="button"
        className="rounded-full bg-[var(--ink)] px-4 py-2 text-sm font-semibold text-white"
        onClick={() => window.parent.postMessage({ type: "rdfz:lesson-identity" }, "*")}
      >
        学生登录
      </button>
    </section>
  );
}
