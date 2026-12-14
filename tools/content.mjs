// 設定檔的讀寫、驗證與匯入規則。import-app、check-site、studio 共用這一份。
// 函式的 root 是網站資料夾，預設是目前的資料夾。
// 2026-12-14 起內容按職責拆到 tools/content/*.mjs（純搬移）；這個檔只轉出原本公開的名字，import 路徑不變。
export { FILES, POSTS_DIR, QUOTE_LIMIT, SLUG, BLOCK_TYPES, TYPES, OPEN, IMAGE_EXT, VIDEO_EXT, MAX_FILE, read, format, writeAtomic, write } from './content/files.mjs';
export { validate, layoutSupports, UPCOMING_KEYS, SKILL_STATUS, ROW_KINDS, ROW_LEVELS, RADAR_MAX_LAYERS, RADAR_MAX_AXES, BLURB_LIMIT, POSITIONING_LIMIT, SHOWCASES, validateIcon, validateRating, validateMembers, DEEP_KEYS } from './content/site.mjs';
export { validatePosts, validateColumns, validateLog } from './content/posts.mjs';
export { validateActivity } from './content/activity.mjs';
export { hostable, hostableBytes, newEntry, reserved, inside, brokenLinks } from './content/apps.mjs';
export { TRAVEL_KEYS, knownCountry, validateTravel } from './content/travel.mjs';
