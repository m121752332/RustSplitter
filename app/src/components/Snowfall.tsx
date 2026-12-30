import { useEffect, useState, type AnimationEvent, type CSSProperties } from "react";
import { useSettings } from "../state";
import { resolveTheme } from "../theme";

/** 刻意做成零星飄雪，不是大雪。 */
const FLAKES = 12;
/** 每秒落下的距離 px。 */
const SPEED = { min: 10, max: 22 };

const between = (min: number, max: number) => min + Math.random() * (max - min);

type FlakeVars = CSSProperties & Record<`--${string}`, string>;

/** 一片雪花的外觀與路線。約三成是六角雪片，其餘是小雪點。 */
function randomFlake(): { crystal: boolean; vars: FlakeVars } {
  const crystal = Math.random() < 0.3;
  const radius = crystal ? between(6.8, 11) : between(2.1, 4.7);
  return {
    crystal,
    vars: {
      "--size": `${radius * 2}px`,
      "--x": `${between(0, 100)}%`,
      "--fall": `${window.innerHeight / between(SPEED.min, SPEED.max)}s`,
      "--sway": `${between(6, 20)}px`,
      "--sway-time": `${between(3, 8)}s`,
      "--angle": `${between(0, 60)}deg`,
      opacity: between(0.6, 0.95),
    },
  };
}

/** 紅白聖誕主題的飄雪。只在視窗作用中時播放，切到別的程式就停在原地，不耗 CPU。 */
export default function Snowfall() {
  const { settings, now } = useSettings();
  return resolveTheme(settings.theme, false, now) === "christmas" ? <Flakes /> : null;
}

function Flakes() {
  const [flakes] = useState(() => Array.from({ length: FLAKES }, () => ({ ...randomFlake(), start: Math.random() })));
  const [playing, setPlaying] = useState(() => document.hasFocus() && !document.hidden);

  useEffect(() => {
    const refresh = () => setPlaying(document.hasFocus() && !document.hidden);
    const pause = () => setPlaying(false);
    window.addEventListener("focus", refresh);
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  // 每次落到底就換一個水平位置，不會一直走同一條線。
  const moveAside = (e: AnimationEvent<HTMLElement>) => {
    if (e.target === e.currentTarget) e.currentTarget.style.setProperty("--x", `${between(0, 100)}%`);
  };

  return (
    <div className={`snow ${playing ? "" : "paused"}`} aria-hidden>
      {flakes.map(({ crystal, vars, start }, i) => (
        <span
          key={i}
          className="flake"
          // 負的延遲讓雪花一開始就散落在畫面各處。
          style={{ ...vars, animationDelay: `calc(var(--fall) * -${start.toFixed(3)})` }}
          onAnimationIteration={moveAside}
        >
          <svg viewBox="-10 -10 20 20">
            {crystal ? (
              <g>
                <path d="M-9 0H9M-4.5 -7.8 4.5 7.8M4.5 -7.8-4.5 7.8" />
                <circle r="3.2" className="core" />
              </g>
            ) : (
              <circle r="8.5" />
            )}
          </svg>
        </span>
      ))}
    </div>
  );
}
