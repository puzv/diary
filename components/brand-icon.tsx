type BrandIconVariant = "badge" | "line" | "stamp";

export function BrandIcon({
  size = 20,
  variant = "badge",
  className,
}: {
  size?: number;
  variant?: BrandIconVariant;
  className?: string;
}) {
  if (variant === "stamp") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="18 11 38 42"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M 25.5 35 C 24.5 30.5 25 25.5 26.2 22.5 L 27.2 14.5 L 33.2 20.2 Q 37 19.2 40.8 20.2 L 46.8 14.5 L 47.8 22.5 C 49 25.5 49.5 30.5 48.5 35 Z"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="32.5" cy="27.5" r="2" fill="currentColor" />
        <circle cx="41.5" cy="27.5" r="2" fill="currentColor" />
        <path
          d="M 34.8 31 Q 35.9 32.5 37 30.9 Q 38.1 32.5 39.2 31"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 22.5 36 H 26.9 M 33.1 36 H 40.9 M 47.1 36 H 51.5"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <ellipse
          cx="30"
          cy="36"
          rx="3.1"
          ry="2.2"
          stroke="currentColor"
          strokeWidth="2.3"
        />
        <ellipse
          cx="44"
          cy="36"
          rx="3.1"
          ry="2.2"
          stroke="currentColor"
          strokeWidth="2.3"
        />
        <path
          d="M 22.5 43.5 H 51.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M 22.5 50 H 39"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (variant === "line") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M 12 6 H 48 A 8 8 0 0 1 56 14 V 48 A 8 8 0 0 1 48 56 H 41 M 41 56 H 12 A 4 4 0 0 1 8 52 V 10 A 4 4 0 0 1 12 6 Z"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path d="M 18 6 V 56" stroke="currentColor" strokeWidth="2.6" />
        <path
          d="M 25.5 35 C 24.5 30.5 25 25.5 26.2 22.5 L 27.2 14.5 L 33.2 20.2 Q 37 19.2 40.8 20.2 L 46.8 14.5 L 47.8 22.5 C 49 25.5 49.5 30.5 48.5 35 Z"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="32.5" cy="27.5" r="2" fill="currentColor" />
        <circle cx="41.5" cy="27.5" r="2" fill="currentColor" />
        <path
          d="M 34.8 31 Q 35.9 32.5 37 30.9 Q 38.1 32.5 39.2 31"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 23.5 36 H 26.9 M 33.1 36 H 40.9 M 47.1 36 H 50.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <ellipse cx="30" cy="36" rx="3.1" ry="2.2" stroke="currentColor" strokeWidth="2.2" />
        <ellipse cx="44" cy="36" rx="3.1" ry="2.2" stroke="currentColor" strokeWidth="2.2" />
        <path d="M 23.5 42.5 H 50.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M 23.5 48.5 H 37.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <path
          d="M 41 47 H 49 V 61 L 45 57.5 L 41 61 Z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M 12 6 H 48 A 8 8 0 0 1 56 14 V 48 A 8 8 0 0 1 48 56 H 12 A 4 4 0 0 1 8 52 V 10 A 4 4 0 0 1 12 6 Z"
        fill="#FAF6EE"
      />
      <path
        d="M 12 6 H 18 V 56 H 12 A 4 4 0 0 1 8 52 V 10 A 4 4 0 0 1 12 6 Z"
        fill="#E6DDD0"
      />
      <path d="M 18 6 V 56" stroke="#1F1E1C" strokeWidth="2.5" />
      <path
        d="M 11.5 18 H 14.5 M 11.5 44 H 14.5"
        stroke="#8C8275"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M 12 6 H 48 A 8 8 0 0 1 56 14 V 48 A 8 8 0 0 1 48 56 H 12 A 4 4 0 0 1 8 52 V 10 A 4 4 0 0 1 12 6 Z"
        stroke="#1F1E1C"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M 25.5 35 C 24.5 30.5 25 25.5 26.2 22.5 L 27.2 14.5 L 33.2 20.2 Q 37 19.2 40.8 20.2 L 46.8 14.5 L 47.8 22.5 C 49 25.5 49.5 30.5 48.5 35 Z"
        fill="#FFFFFF"
        stroke="#1F1E1C"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M 28.4 21.2 L 29 17.4 L 31.8 20.4 Z" fill="#E59A8C" />
      <path d="M 45.6 21.2 L 45 17.4 L 42.2 20.4 Z" fill="#E59A8C" />
      <circle cx="32.5" cy="27.5" r="2" fill="#1F1E1C" />
      <circle cx="41.5" cy="27.5" r="2" fill="#1F1E1C" />
      <path
        d="M 34.8 31 Q 35.9 32.5 37 30.9 Q 38.1 32.5 39.2 31"
        stroke="#1F1E1C"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M 23.5 36 H 50.5" stroke="#1F1E1C" strokeWidth="2.4" strokeLinecap="round" />
      <ellipse cx="30" cy="36" rx="3.1" ry="2.2" fill="#FFFFFF" stroke="#1F1E1C" strokeWidth="2.2" />
      <ellipse cx="44" cy="36" rx="3.1" ry="2.2" fill="#FFFFFF" stroke="#1F1E1C" strokeWidth="2.2" />
      <path d="M 23.5 42.5 H 50.5" stroke="#8C8275" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M 23.5 48.5 H 37.5" stroke="#8C8275" strokeWidth="2.3" strokeLinecap="round" />
      <path
        d="M 41 47 H 49 V 61 L 45 57.5 L 41 61 Z"
        fill="#C84B38"
        stroke="#1F1E1C"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}
