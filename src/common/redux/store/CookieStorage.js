/**
 * Redux-Persist CookieStorage (ESM 호환 순수 구현체)
 * - 표준 보안 지침(0-1, 1항): JS 접근 호환성을 위해 HttpOnly=false 유지 + Secure=isHttps, SameSite=Lax 기본 적용
 */

const defaultBrowserCookies = {
  get(key) {
    if (typeof document === 'undefined') return undefined;
    const pairs = document.cookie ? document.cookie.split('; ') : [];
    for (let i = 0; i < pairs.length; i += 1) {
      const idx = pairs[i].indexOf('=');
      const rawKey = idx < 0 ? pairs[i] : pairs[i].slice(0, idx);
      try {
        if (decodeURIComponent(rawKey) === key) {
          const rawVal = idx < 0 ? '' : pairs[i].slice(idx + 1);
          return decodeURIComponent(rawVal);
        }
      } catch {
        // ignore malformed cookie key
      }
    }
    return undefined;
  },
  set(key, value, options = {}) {
    if (typeof document === 'undefined') return;
    const encodedKey = key
      .replace(/[^#$&+\^`|]/g, encodeURIComponent)
      .replace(/\(/g, '%28')
      .replace(/\)/g, '%29');
    const encodedVal = String(value).replace(/[^!#$&-+\--:<-\[\]-~]/g, encodeURIComponent);
    let expires = options.expires;
    if (value === undefined) {
      expires = new Date(0);
    } else if (typeof expires === 'number') {
      expires = expires === Infinity
        ? new Date('Fri, 31 Dec 9999 23:59:59 UTC')
        : new Date(Date.now() + expires * 1000);
    } else if (typeof expires === 'string') {
      expires = new Date(expires);
    }
    const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
    const path = options.path || '/';
    const sameSite = options.sameSite || 'Lax';
    const secure = options.secure !== undefined ? options.secure : isHttps;

    let cookieStr = `${encodedKey}=${encodedVal}`;
    if (path) cookieStr += `;path=${path}`;
    if (options.domain) cookieStr += `;domain=${options.domain}`;
    if (expires instanceof Date && !isNaN(expires.getTime())) {
      cookieStr += `;expires=${expires.toUTCString()}`;
    }
    if (sameSite) cookieStr += `;SameSite=${sameSite}`;
    if (secure) cookieStr += ';Secure';
    document.cookie = cookieStr;
  },
  expire(key, options = {}) {
    this.set(key, undefined, options);
  },
};

export class CookieStorage {
  constructor(cookies = defaultBrowserCookies, options = {}) {
    this.cookies = cookies || defaultBrowserCookies;
    this.keyPrefix = options.keyPrefix || '';
    this.indexKey = options.indexKey || 'reduxPersistIndex';
    this.expiration = options.expiration || {};
    if (!this.expiration.default) {
      this.expiration.default = null;
    }
    const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
    this.setCookieOptions = Object.assign(
      { path: '/', sameSite: 'Lax', secure: isHttps },
      options.setCookieOptions || {}
    );
  }

  getItem(key, callback) {
    const item = (this.cookies && this.cookies.get(this.keyPrefix + key)) || null;
    if (callback) {
      callback(null, item);
    }
    return Promise.resolve(item);
  }

  setItem(key, value, callback) {
    const options = Object.assign({}, this.setCookieOptions);
    let expires = this.expiration.default;
    if (typeof this.expiration[key] !== 'undefined') {
      expires = this.expiration[key];
    }
    if (expires) {
      options["expires"] = expires;
    }

    if (this.cookies && this.cookies.set) {
      this.cookies.set(this.keyPrefix + key, value, options);
    }

    const indexOptions = Object.assign({}, this.setCookieOptions);
    if (this.expiration.default) {
      indexOptions["expires"] = this.expiration.default;
    }

    return this.getAllKeys().then((allKeys) => {
      if (allKeys.indexOf(key) === -1) {
        allKeys.push(key);
        if (this.cookies && this.cookies.set) {
          this.cookies.set(this.indexKey, JSON.stringify(allKeys), indexOptions);
        }
      }
      if (callback) {
        callback(null);
      }
      return Promise.resolve(null);
    });
  }

  removeItem(key, callback) {
    if (this.cookies && this.cookies.expire) {
      this.cookies.expire(this.keyPrefix + key, this.setCookieOptions);
    }

    return this.getAllKeys().then((allKeys) => {
      const filtered = allKeys.filter((k) => k !== key);
      if (this.cookies && this.cookies.set) {
        this.cookies.set(this.indexKey, JSON.stringify(filtered), this.setCookieOptions);
      }
      if (callback) {
        callback(null);
      }
      return Promise.resolve(null);
    });
  }

  getAllKeys(callback) {
    let result = [];
    if (this.cookies && this.cookies.get) {
      const cookie = this.cookies.get(this.indexKey);
      if (cookie) {
        try {
          result = JSON.parse(cookie);
        } catch (e) {
          result = [];
        }
      }
    }

    if (callback) {
      callback(null, result);
    }
    return Promise.resolve(result);
  }
}

export default CookieStorage;
