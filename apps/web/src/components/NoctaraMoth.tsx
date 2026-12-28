import React from "react";

export type MothMood =
  | "logo"
  | "idle"
  | "curious"
  | "sparkle"
  | "sleepy"
  | "organizing"
  | "diary"
  | "oops"
  | "celebrate";

export const NoctaraMothSprite: React.FC = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="0"
    height="0"
    aria-hidden="true"
    style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}
  >
    <defs>
      <path id="n-star4" d="M0-5 Q1-1 4 0 Q1 1 0 5 Q-1 1-4 0 Q-1-1 0-5Z" />

      <g id="n-flower8">
        <path
          fill="#B8A1FF"
          d="M0-8 Q2-5 1-2 Q5-6 6-6 Q6-3 2-1 Q6-2 8 0 Q5 2 2 1 Q6 5 6 6 Q3 6 1 2 Q2 6 0 8 Q-2 5-1 2 Q-5 6-6 6 Q-6 3-2 1 Q-6 2-8 0 Q-5-2-2-1 Q-6-5-6-6 Q-3-6-1-2 Q-2-6 0-8Z"
        />
        <circle r="2.7" fill="#F5F3FF" />
        <circle r="1.2" fill="#1B1D33" />
      </g>

      <path
        id="n-moon"
        fill="#B8A1FF"
        d="M58 4 C45 6 44 23 54 29 C61 34 71 31 76 24 C82 14 75 6 69 4 C77 12 75 23 66 25 C54 28 49 13 58 4Z"
      />

      <g id="n-feather-left">
        <path fill="#B8A1FF" d="M54 53 C43 52 32 44 29 33 C41 35 51 43 54 53Z" />
        <path
          fill="none"
          stroke="#1B1D33"
          strokeWidth=".8"
          opacity=".65"
          d="M32 36 L52 51 M36 39 L35 35 M40 42 L39 37 M44 45 L43 40 M48 48 L47 44 M37 40 L32 40 M41 43 L35 44 M45 46 L40 48"
        />
      </g>

      <path
        id="n-wing-left-shape"
        d="M61 49 C44 53 18 66 8 83 C5 90 14 95 26 97 C32 98 32 106 42 107 C53 109 59 98 61 87 C63 73 62 58 61 49Z"
      />

      <clipPath id="n-wing-left-clip">
        <use href="#n-wing-left-shape" />
      </clipPath>

      <g id="n-wing-left">
        <use href="#n-wing-left-shape" fill="#B8A1FF" />
        <g clipPath="url(#n-wing-left-clip)">
          <path
            fill="#1B1D33"
            d="M18 70 C18 78 26 82 35 78 C39 88 48 92 58 74 L63 83 C57 103 42 102 36 91 C27 90 16 88 16 81Z"
          />
          <path
            fill="none"
            stroke="#B8A1FF"
            strokeWidth=".65"
            opacity=".65"
            d="M19 77 L23 72 M22 83 L28 76 M27 86 L32 79 M34 88 L36 81 M39 94 L42 85 M44 96 L47 87 M49 94 L52 84 M54 90 L57 79"
          />
          <path
            fill="#B8A1FF"
            stroke="#F5F3FF"
            strokeWidth="1.45"
            strokeLinejoin="round"
            d="M60 50 C45 55 30 62 23 69 C20 77 26 83 34 80 C37 89 45 91 51 84 C56 76 59 60 60 50Z"
          />
          <path
            fill="none"
            stroke="#F5F3FF"
            strokeWidth="1.1"
            opacity=".8"
            d="M60 50 L43 70 L35 81 M43 70 Q47 74 52 72 M43 74 L41 87 M53 62 L48 86"
          />
          <circle cx="46" cy="64" r="5.5" fill="#F5F3FF" />
          <circle cx="46" cy="64" r="3.5" fill="#B8A1FF" />
          <circle cx="46" cy="64" r="1.8" fill="#1B1D33" />

          <circle cx="32" cy="71" r="4.6" fill="#F5F3FF" opacity=".85" />
          <circle cx="32" cy="71" r="3.2" fill="#B8A1FF" />
          <circle cx="32" cy="71" r="1.6" fill="#F5F3FF" />

          <g fill="#1B1D33" opacity=".35">
            <circle cx="13" cy="86" r="1.2" />
            <circle cx="18" cy="90" r="1.1" />
            <circle cx="25" cy="92" r="1.3" />
            <circle cx="30" cy="96" r="1.1" />
            <circle cx="36" cy="101" r="1.25" />
            <circle cx="43" cy="102" r="1.15" />
            <circle cx="50" cy="99" r="1.2" />
            <circle cx="55" cy="94" r="1.1" />
          </g>
        </g>
      </g>

      <g id="n-body">
        <path
          fill="#1B1D33"
          d="M61 49 C58 55 58 65 60 72 C57 88 58 107 64 117 C70 107 71 88 68 72 C70 65 70 55 67 49Z"
        />
        <ellipse cx="64" cy="58" rx="2.7" ry="4.8" fill="#B8A1FF" />
        <g fill="none" stroke="#F5F3FF" strokeWidth="2.15" strokeLinecap="round" strokeLinejoin="round">
          <path d="M60.5 69 Q64 79 67.5 69" />
          <path d="M60 79 Q64 87 68 79" />
          <path d="M59.8 89 Q64 95 68.2 89" />
          <path d="M60 98 Q64 103 68 98" />
          <path d="M61 106 Q64 110 67 106" />
        </g>
        <path fill="#F5F3FF" d="M58.5 49 C59 42 69 42 69.5 49 Q64 51 58.5 49Z" />
      </g>

      <g id="n-antennae" fill="none" stroke="#A7A9BE" strokeWidth="1.65" strokeLinecap="round">
        <path d="M62.5 44 C59 38 55 38 51 39 C45 40 44 33 39 31" />
        <path d="M65.5 44 C69 38 73 38 77 39 C83 40 84 33 89 31" />
      </g>

      <g id="n-moth">
        <use href="#n-feather-left" />
        <use href="#n-feather-left" transform="translate(128 0) scale(-1 1)" />
        <use href="#n-antennae" />
        <use href="#n-wing-left" />
        <use href="#n-wing-left" transform="translate(128 0) scale(-1 1)" />
        <use href="#n-body" />
      </g>

      <symbol id="noctara-logo" viewBox="0 0 128 128">
        <use href="#n-moon" />
        <use href="#n-moth" />
        <use href="#n-star4" fill="#7FE0D6" transform="translate(24 28) scale(.75)" />
        <use href="#n-star4" fill="#7FE0D6" transform="translate(104 28) scale(.75)" />
      </symbol>

      <symbol id="noctara-idle" viewBox="0 0 128 128">
        <use href="#n-moth" />
        <use href="#n-star4" fill="#B8A1FF" transform="translate(64 20) scale(.65)" />
      </symbol>

      <symbol id="noctara-curious" viewBox="0 0 128 128">
        <use href="#n-moth" transform="rotate(-5 64 76)" />
        <path
          fill="none"
          stroke="#7FE0D6"
          strokeWidth="2"
          strokeLinecap="round"
          d="M91 17 C91 10 101 10 101 17 C101 21 96 21 96 25"
        />
        <circle cx="96" cy="29" r="1.4" fill="#7FE0D6" />
      </symbol>

      <symbol id="noctara-sparkle" viewBox="0 0 128 128">
        <use href="#n-moth" />
        <g fill="#7FE0D6">
          <use href="#n-star4" transform="translate(22 22)" />
          <use href="#n-star4" transform="translate(105 29) scale(.8)" />
          <use href="#n-star4" transform="translate(94 111) scale(.65)" />
        </g>
        <use href="#n-flower8" transform="translate(64 17) scale(.8)" />
      </symbol>

      <symbol id="noctara-sleepy" viewBox="0 0 128 128">
        <use href="#n-moon" />
        <use href="#n-moth" />
        <path
          fill="none"
          stroke="#A7A9BE"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M94 16 H102 L94 24 H102 M106 8 H112 L106 14 H112"
        />
      </symbol>

      <symbol id="noctara-organizing" viewBox="0 0 128 128">
        <use href="#n-moth" />
        <path
          fill="#1B1D33"
          stroke="#B8A1FF"
          strokeWidth="1.4"
          strokeLinejoin="round"
          d="M48 11 H73 V24 H48Z M52 8 H77 V21 H52Z M56 5 H81 V18 H56Z"
        />
        <path
          fill="none"
          stroke="#7FE0D6"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M61 11 L64 14 L70 8"
        />
      </symbol>

      <symbol id="noctara-diary" viewBox="0 0 128 128">
        <use href="#n-moth" />
        <path
          fill="#1B1D33"
          stroke="#B8A1FF"
          strokeWidth="1.4"
          strokeLinejoin="round"
          d="M49 9 Q57 6 64 10 Q71 6 79 9 V25 Q71 22 64 26 Q57 22 49 25Z"
        />
        <path
          fill="none"
          stroke="#F5F3FF"
          strokeWidth="1"
          opacity=".8"
          d="M64 10 V26 M53 13 Q57 12 60 14 M53 17 Q57 16 60 18 M68 14 Q72 12 75 13 M68 18 Q72 16 75 17"
        />
        <path fill="#7FE0D6" d="M73 8 H76 V17 L74.5 15 L73 17Z" />
      </symbol>

      <symbol id="noctara-oops" viewBox="0 0 128 128">
        <use href="#n-moth" transform="rotate(4 64 76)" />
        <path
          fill="#7FE0D6"
          d="M97 12 C96 16 92 20 92 23 A5 5 0 0 0 102 23 C102 20 98 16 97 12Z"
        />
        <path fill="none" stroke="#F5F3FF" strokeWidth="1.7" strokeLinecap="round" d="M27 15 V22" />
        <circle cx="27" cy="26" r="1" fill="#F5F3FF" />
      </symbol>

      <symbol id="noctara-celebrate" viewBox="0 0 128 128">
        <use href="#n-moth" />
        <use href="#n-flower8" transform="translate(64 16) scale(.85)" />
        <g fill="#7FE0D6">
          <use href="#n-star4" transform="translate(20 27)" />
          <use href="#n-star4" transform="translate(108 23)" />
        </g>
        <g fill="none" stroke="#B8A1FF" strokeWidth="1.8" strokeLinecap="round">
          <path d="M35 13 L38 17 M88 10 L85 15 M13 42 L17 43 M112 42 L116 40" />
        </g>
        <g fill="#F5F3FF">
          <circle cx="27" cy="7" r="1.3" />
          <circle cx="100" cy="8" r="1.3" />
          <circle cx="10" cy="30" r="1" />
          <circle cx="118" cy="31" r="1" />
        </g>
      </symbol>
    </defs>
  </svg>
);

interface NoctaraMothProps {
  mood?: MothMood;
  size?: number;
  title?: string;
  className?: string;
  glow?: boolean;
}

export const NoctaraMoth: React.FC<NoctaraMothProps> = ({
  mood = "idle",
  size = 64,
  title,
  className = "",
  glow = true,
}) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 128 128"
      width={size}
      height={size}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      className={`noctara-moth noctara-moth--${mood} ${glow ? "noctara-moth--glow" : ""} ${className}`.trim()}
    >
      {title && <title>{title}</title>}
      <use href={`#noctara-${mood}`} />
    </svg>
  );
};
