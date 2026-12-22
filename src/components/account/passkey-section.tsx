"use client";

import { useEffect, useState } from "react";
import { deletePasskey, listPasskeys, loginWithPasskey, passkeySupported, registerPasskey, type PasskeyInfo } from "@/lib/plan";
import { T } from "@/components/i18n/t";

/**
 * Passkey sign-in (Face ID / fingerprint): a signed-in reader registers this device once, and
 * later sign-ins on it need no mail. The mailed link/code remain the fallback and recovery.
 * Only the public key is kept on the server; the biometric never leaves the device.
 */

const deviceLabel = (): string => {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Macintosh/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows";
  return "この端末";
};

export function PasskeyLoginButton() {
  const [supported, setSupported] = useState(false);
  const [status, setStatus] = useState<"idle" | "working" | "error">("idle");
  useEffect(() => {
    queueMicrotask(() => setSupported(passkeySupported()));
  }, []);
  if (!supported) return null;
  return (
    <div className="mt-5">
      <button
        type="button"
        disabled={status === "working"}
        onClick={() => {
          setStatus("working");
          loginWithPasskey().then(
            () => setStatus("idle"),
            () => setStatus("error"),
          );
        }}
        className="min-h-11 rounded-md bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
      >
        {status === "working" ? (
          <T m={{ ja: "確認しています…", en: "Checking…" }} />
        ) : (
          <T m={{ ja: "顔認証・指紋認証でログイン", en: "Sign in with Face ID / fingerprint" }} />
        )}
      </button>
      {status === "error" && (
        <p className="mt-2 max-w-2xl text-xs leading-5 text-muted-foreground">
          <T
            m={{
              ja: "この端末に登録されたパスキーが見つからないか、認証が完了しませんでした。メールでログインした後、アカウント画面でこの端末を登録できます。",
              en: "No passkey for this device was found, or the check did not complete. Sign in by mail first, then register this device on the account page.",
            }}
          />
        </p>
      )}
    </div>
  );
}

export function PasskeySection() {
  const [supported, setSupported] = useState(false);
  const [passkeys, setPasskeys] = useState<PasskeyInfo[] | null>(null);
  const [status, setStatus] = useState<"idle" | "working" | "error">("idle");

  const reload = () => {
    listPasskeys().then(setPasskeys, () => setPasskeys([]));
  };
  useEffect(() => {
    queueMicrotask(() => {
      setSupported(passkeySupported());
      reload();
    });
  }, []);

  return (
    <div className="mt-8 border-t border-border pt-6">
      <h2 className="text-base font-semibold">
        <T m={{ ja: "顔認証・指紋認証（パスキー）", en: "Face ID / fingerprint (passkey)" }} />
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        <T
          m={{
            ja: "この端末を登録すると、次からメールのリンクやコードなしで、顔認証・指紋認証でログインできます。生体情報は端末の外に出ません。サーバーに保存するのは公開鍵だけです。端末をなくした場合は、これまでどおりメールでログインできます。",
            en: "Register this device and later sign-ins need no mailed link or code — Face ID or your fingerprint is enough. Biometrics never leave the device; the server keeps only a public key. If you lose the device, mail sign-in still works as before.",
          }}
        />
      </p>
      {passkeys && passkeys.length > 0 && (
        <ul className="mt-4 max-w-md divide-y divide-border">
          {passkeys.map((p) => (
            <li key={p.id} className="flex min-h-11 items-center justify-between gap-3 py-2">
              <span className="text-sm">
                {p.label}
                <span className="ml-2 text-xs text-muted-foreground">
                  {new Date(p.createdAt).toLocaleDateString("ja-JP", { year: "numeric", month: "long", day: "numeric" })}
                  <T m={{ ja: "登録", en: " registered" }} />
                </span>
              </span>
              <button
                type="button"
                className="min-h-11 rounded-md border border-border px-3 py-1 text-sm"
                onClick={() => {
                  deletePasskey(p.id).then(reload, () => setStatus("error"));
                }}
              >
                <T m={{ ja: "削除", en: "Delete" }} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {supported ? (
        <p className="mt-4">
          <button
            type="button"
            disabled={status === "working"}
            onClick={() => {
              setStatus("working");
              registerPasskey(deviceLabel()).then(
                () => {
                  setStatus("idle");
                  reload();
                },
                () => setStatus("error"),
              );
            }}
            className="min-h-11 rounded-md bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
          >
            {status === "working" ? (
              <T m={{ ja: "登録しています…", en: "Registering…" }} />
            ) : (
              <T m={{ ja: "この端末を登録する", en: "Register this device" }} />
            )}
          </button>
        </p>
      ) : (
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          <T m={{ ja: "このブラウザはパスキーに対応していません。", en: "This browser does not support passkeys." }} />
        </p>
      )}
      {status === "error" && (
        <p className="mt-2 text-xs text-muted-foreground">
          <T m={{ ja: "登録できませんでした。端末の画面ロック（顔認証・指紋・暗証番号）が有効か確認して、もう一度お試しください。", en: "Could not register. Check that this device has a screen lock (Face ID, fingerprint or PIN) and try again." }} />
        </p>
      )}
    </div>
  );
}
