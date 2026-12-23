import React, { createContext, useContext, useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const ThemeContext = createContext();

// Route to theme mapping (긴 경로가 먼저 매칭되도록 선언)
const routeThemeMap = {
  '/survey_management': 'survey-management',
  '/survey_creation': 'survey-management',
  '/data_status': 'data-dashboard',
  '/data_management': 'data-management',
  '/variable_list': 'data-management',
  '/field_management': 'field-management',
  '/ai_open_analysis': 'ai-open-analysis',
  '/project': 'ai-open-analysis',
  '/respondent_management': 'respondent-management',
  '/board/patchnotes': 'board-patchnotes',
  '/board/notice': 'board-notice',
  '/board': 'board-notice',
  '/inquiry': 'board-inquiry',
};

export const ThemeProvider = ({ children }) => {
  const location = useLocation();

  useEffect(() => {
    // Determine theme based on current route (홈/로그인 등 미매칭 공개 경로는 오렌지 대신 purple 적용)
    let theme = 'purple';

    for (const [route, themeName] of Object.entries(routeThemeMap)) {
      if (location.pathname.startsWith(route)) {
        theme = themeName;
        break;
      }
    }

    // Apply theme to both html and body (AppLayout이 body에 남긴 이전 모듈 data-theme="aiOpen" 잔류 방지)
    document.documentElement.setAttribute('data-theme', theme);
    document.body?.setAttribute('data-theme', theme);

    // H-SRT(/data_status) 외부 화면(로그인, 메인, 타 모듈 등)에서는 고객사 브랜드 테마(data-srt-brand) 잔류 속성 제거
    if (!location.pathname.startsWith('/data_status')) {
      document.documentElement.removeAttribute('data-srt-brand');
      document.documentElement.style.removeProperty('--srt-brand');
      document.documentElement.style.removeProperty('--srt-brand-secondary');
      document.documentElement.style.removeProperty('--srt-brand-accent');
      document.documentElement.style.removeProperty('--srt-brand-surface');
      document.documentElement.style.removeProperty('--srt-font-family');
      document.body?.style?.removeProperty('font-family');
    }
  }, [location.pathname]);

  return <ThemeContext.Provider value={{}}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

export default ThemeProvider;
