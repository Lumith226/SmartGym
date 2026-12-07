export const THEME_STORAGE_KEY = 'smartgym.theme';

export const THEME_INIT_SCRIPT = `(function(){try{document.documentElement.classList.toggle('dark',localStorage.getItem('${THEME_STORAGE_KEY}')==='dark');}catch(e){}})();`;
