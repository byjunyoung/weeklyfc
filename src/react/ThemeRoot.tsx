// 모든 React 섬의 바깥. Astryx 테마(기기 설정에 따라 밝게·어둡게), 한국어 기본 문구, 토스트 자리를 한 번에 건다.
// 하단 탭 높이(--tabbar-h)만큼 토스트와 떠 있는 층이 위로 올라간다.
import { InternationalizationProvider } from '@astryxdesign/core/i18n';
import { LayerProvider } from '@astryxdesign/core/Layer';
import { Theme } from '@astryxdesign/core/theme';
import koKR from '@astryxdesign/core/locales/ko-KR.generated.js';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';
import type { ReactNode } from 'react';

export default function ThemeRoot({ children }: { children: ReactNode }) {
  return (
    <Theme theme={neutralTheme} mode="system">
      <InternationalizationProvider locale="ko-KR" messages={{ 'ko-KR': koKR }}>
        <LayerProvider inset={{ blockEnd: 'var(--tabbar-h)' }}>{children}</LayerProvider>
      </InternationalizationProvider>
    </Theme>
  );
}
