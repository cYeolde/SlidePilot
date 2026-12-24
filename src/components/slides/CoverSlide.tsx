import { SCENARIO_META, type Slide, type ThemeTokens } from "../../engine/schema";
import type { SlideContext } from "./SlideRenderer";
import { pad2 } from "./themeVars";

interface Props {
  slide: Slide;
  theme: ThemeTokens;
  ctx: SlideContext;
}

function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (m) return `${m[1]}.${m[2]}.${m[3]}`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`;
}

const DECOR_COLS = 10;
const DECOR_ROWS = 5;

export function CoverSlide({ slide, theme, ctx }: Props) {
  const scenario = SCENARIO_META[ctx.scenario];
  return (
    <>
      <div className="sd-cover-decor" aria-hidden>
        {Array.from({ length: DECOR_COLS * DECOR_ROWS }, (_, i) => {
          const row = Math.floor(i / DECOR_COLS);
          const col = i % DECOR_COLS;
          const on = col + row === DECOR_COLS - 1 || (row === DECOR_ROWS - 1 && col === DECOR_COLS - 1);
          return <i key={i} data-on={on ? "" : undefined} />;
        })}
      </div>

      <div className="sd-cover-top" style={{ maxWidth: "calc(100% - 280px)" }}>
        <span className="sd-badge">
          <i />
          {scenario.englishLabel}
        </span>
        {slide.eyebrow ? <span className="sd-cover-eyebrow">{slide.eyebrow}</span> : null}
      </div>

      <div className="sd-cover-main">
        <h1 className="sd-cover-title">{slide.title || <span className="sd-placeholder">输入演示主题</span>}</h1>
        <div className="sd-cover-rule" />
        {slide.subtitle ? <p className="sd-cover-sub">{slide.subtitle}</p> : null}
      </div>

      <dl className="sd-cover-meta">
        <div>
          <dt>Scenario</dt>
          <dd>{scenario.label}</dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>{formatDate(ctx.updatedAt)}</dd>
        </div>
        <div>
          <dt>Slides</dt>
          <dd>{pad2(ctx.total)}</dd>
        </div>
        <div>
          <dt>Theme</dt>
          <dd>{theme.name}</dd>
        </div>
      </dl>
    </>
  );
}
