import type { ReactNode } from "react";
import { Brand } from "./AppLayout";
import { PageIcon } from "./icons";
import { PAGES } from "./pages";

/** Split-screen auth layout: brand panel on the left, the form on the right. */
export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="auth">
      <aside className="auth-panel">
        <Brand />
        <div>
          <h2 className="auth-headline">
            Train. Build.
            <br />
            Recover. <em>Repeat.</em>
          </h2>
          <p className="auth-lede">
            One place for every pillar of your growth: running, football, recovery, code and the daily habits that hold it all together.
          </p>
        </div>
        <div className="auth-pillars">
          {PAGES.filter((p) => p.id !== "dashboard").map((p) => (
            <span key={p.id} data-pillar={p.id}>
              <i>
                <PageIcon page={p.id} />
              </i>
              {p.label}
            </span>
          ))}
        </div>
      </aside>

      <div className="auth-form-side">
        <div className="auth-card">
          <div className="auth-mobile-brand">
            <Brand />
          </div>
          <div>
            <h1>{title}</h1>
            <div className="sub">{subtitle}</div>
          </div>
          {children}
          <div className="auth-switch">{footer}</div>
        </div>
      </div>
    </div>
  );
}
