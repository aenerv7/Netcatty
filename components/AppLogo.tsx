import React from 'react';

interface AppLogoProps {
  className?: string;
}

export const AppLogo: React.FC<AppLogoProps> = ({ className }) => (
  <svg viewBox="0 0 1024 1024" className={className} aria-hidden="true">
    <rect width="1024" height="1024" rx="192" fill="hsl(var(--primary))" />
    {/* Compensate for the transparent Android launcher margins. */}
    <image href="./rabbit.webp" x="-124" y="-124" width="1272" height="1272" />
  </svg>
);

export default AppLogo;
