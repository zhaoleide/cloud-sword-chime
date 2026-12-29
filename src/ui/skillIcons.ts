import type { DamageSourceId, EncounterChoice, MeridianId, SkillDamageEntry } from "../types";

export type EquipIconId =
  | "equip_weapon"
  | "equip_robe"
  | "equip_helm"
  | "equip_amulet"
  | "equip_ring"
  | "equip_boots";

export type SkillIconId = DamageSourceId | EncounterChoice["id"] | MeridianId | EquipIconId;

export interface SkillIconOptions {
  size?: number;
  color?: string;
  golden?: boolean;
}

function escapeAttr(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function getMotif(id: SkillIconId, fg: string, acc: string, ink: string): string {
  switch (id) {
    // ====== 4 本命主修 ======
    case "taibai_sword":
      return `
        <path d="M9 24.5 A11.5 11.5 0 0 0 27 11.5" fill="none" stroke="${acc}" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="3 2.5"/>
        <path d="M18 5.5 L20.8 11 L19.6 22.8 L16.4 22.8 L15.2 11 Z" fill="${fg}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
        <line x1="18" y1="8" x2="18" y2="21.5" stroke="#fff9eb" stroke-width="1.1" stroke-linecap="round" opacity="0.85"/>
        <path d="M11.8 23.2 Q18 20.6 24.2 23.2 L23 24.9 Q18 23.1 13 24.9 Z" fill="${acc}" stroke="${ink}" stroke-width="1"/>
        <rect x="16.7" y="24.5" width="2.6" height="4.8" rx="0.8" fill="${ink}"/>
        <circle cx="18" cy="30.2" r="1.7" fill="${acc}" stroke="${ink}" stroke-width="0.9"/>
      `;
    case "qiankun_disc":
      return `
        <polygon points="13.5,6.5 22.5,6.5 29.5,13.5 29.5,22.5 22.5,29.5 13.5,29.5 6.5,22.5 6.5,13.5" fill="none" stroke="${fg}" stroke-width="2"/>
        <circle cx="18" cy="18" r="8.2" fill="none" stroke="${ink}" stroke-width="1.1" opacity="0.72"/>
        <path d="M18 12.2 A5.8 5.8 0 1 1 18 23.8 A2.9 2.9 0 0 1 18 18 A2.9 2.9 0 0 0 18 12.2 Z" fill="${fg}" stroke="${ink}" stroke-width="0.8"/>
        <circle cx="18" cy="15.1" r="1.15" fill="${ink}"/>
        <circle cx="18" cy="20.9" r="1.15" fill="#fff8e8"/>
        <path d="M18 6.5V9.5 M18 26.5V29.5 M6.5 18H9.5 M26.5 18H29.5" stroke="${acc}" stroke-width="1.6" stroke-linecap="round"/>
      `;
    case "purple_seal":
      return `
        <rect x="9.5" y="9.5" width="17" height="17" rx="2" fill="${fg}" fill-opacity="0.24" stroke="${fg}" stroke-width="2"/>
        <path d="M12.5 13.2 H23.5 M14.2 15.8 H15.8 M20.2 15.8 H21.8 M18 13.2 V23.4" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"/>
        <rect x="13.5" y="18.2" width="9" height="5.4" rx="0.6" fill="none" stroke="${ink}" stroke-width="1.5"/>
        <line x1="13.5" y1="20.9" x2="22.5" y2="20.9" stroke="${ink}" stroke-width="1.2"/>
        <path d="M6.2 10 L8.8 11.4 M29.8 10 L27.2 11.4 M6.5 25.5 L9.1 24.1 M29.5 25.5 L26.9 24.1" stroke="${acc}" stroke-width="1.6" stroke-linecap="round"/>
      `;
    case "fire_furnace":
      return `
        <path d="M18 6.2 C15.2 9.4 15.4 11.6 18 13.4 C20.6 11.6 20.8 9.4 18 6.2 Z" fill="${acc}" stroke="${ink}" stroke-width="0.9"/>
        <circle cx="10.2" cy="14.5" r="2.2" fill="none" stroke="${fg}" stroke-width="1.7"/>
        <circle cx="25.8" cy="14.5" r="2.2" fill="none" stroke="${fg}" stroke-width="1.7"/>
        <path d="M10.5 14.5 H25.5 L24.5 19.8 C24.1 23.6 21.4 25.4 18 25.4 C14.6 25.4 11.9 23.6 11.5 19.8 Z" fill="${fg}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M13 24.8 L11.4 29.8 M23 24.8 L24.6 29.8 M18 25.4 L18 29.8" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>
        <circle cx="18" cy="19.8" r="2.1" fill="${acc}"/>
      `;

    // ====== 12 辅修神通 ======
    case "shadow_split":
      return `
        <path d="M8 24 Q14 10 26 8 Q18 16 14 27 Z" fill="${fg}" fill-opacity="0.34" stroke="${fg}" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M11 27 Q19 14 29.5 13 Q21.5 19.5 17 29.5 Z" fill="${fg}" stroke="${ink}" stroke-width="1.1" stroke-linejoin="round"/>
        <path d="M6.5 19 Q11.5 9.5 21 6.5 Q15.5 12 12 20 Z" fill="${acc}" stroke="${ink}" stroke-width="0.9" stroke-linejoin="round"/>
      `;
    case "sword_rain":
      return `
        <path d="M8 11 Q18 5.5 28 11" fill="none" stroke="${acc}" stroke-width="1.6" stroke-linecap="round" opacity="0.75"/>
        <path d="M10 12 V22 M14 9 V26 M18 11 V30 M22 9 V25 M26 12 V21" stroke="${fg}" stroke-width="2" stroke-linecap="round"/>
        <path d="M10 22 L10 25 M14 26 L14 29 M18 27 L18 30.5 M22 25 L22 28 M26 21 L26 24" stroke="${ink}" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M8 14 H12 M12 11.5 H16 M16 13 H20 M20 11.5 H24 M24 14 H28" stroke="${acc}" stroke-width="1.3" stroke-linecap="round"/>
      `;
    case "willow_wind":
      return `
        <circle cx="18" cy="18" r="7.5" fill="none" stroke="${acc}" stroke-width="1.1" stroke-dasharray="3 2"/>
        <path d="M18 18 C18 11 22 7 25.5 9.5 C23 12 21 15 18 18 Z" fill="${fg}" stroke="${ink}" stroke-width="1"/>
        <path d="M18 18 C25 18 29 22 26.5 25.5 C24 23 21 21 18 18 Z" fill="${fg}" stroke="${ink}" stroke-width="1"/>
        <path d="M18 18 C18 25 14 29 10.5 26.5 C13 24 15 21 18 18 Z" fill="${fg}" stroke="${ink}" stroke-width="1"/>
        <path d="M18 18 C11 18 7 14 9.5 10.5 C12 13 15 15 18 18 Z" fill="${fg}" stroke="${ink}" stroke-width="1"/>
        <circle cx="18" cy="18" r="2.6" fill="${acc}" stroke="${ink}" stroke-width="1"/>
      `;
    case "bagua_seal":
      return `
        <polygon points="18,9.5 8.5,25.5 27.5,25.5" fill="${fg}" fill-opacity="0.16" stroke="${acc}" stroke-width="1.6" stroke-linejoin="round"/>
        <rect x="16.2" y="6.8" width="3.6" height="6.8" rx="0.8" fill="${fg}" stroke="${ink}" stroke-width="1"/>
        <rect x="6.8" y="22.4" width="3.6" height="6.8" rx="0.8" fill="${fg}" stroke="${ink}" stroke-width="1"/>
        <rect x="25.6" y="22.4" width="3.6" height="6.8" rx="0.8" fill="${fg}" stroke="${ink}" stroke-width="1"/>
        <circle cx="18" cy="20" r="2.2" fill="${acc}" stroke="${ink}" stroke-width="0.9"/>
      `;
    case "twin_orbit":
      return `
        <ellipse cx="18" cy="18" rx="11.5" ry="6.2" transform="rotate(-24 18 18)" fill="none" stroke="${fg}" stroke-width="1.9"/>
        <ellipse cx="18" cy="18" rx="11.5" ry="6.2" transform="rotate(24 18 18)" fill="none" stroke="${acc}" stroke-width="1.6" opacity="0.88"/>
        <circle cx="8.6" cy="14" r="2.6" fill="${acc}" stroke="${ink}" stroke-width="1"/>
        <circle cx="27.4" cy="22" r="2.6" fill="${fg}" stroke="${ink}" stroke-width="1"/>
        <circle cx="18" cy="18" r="2.1" fill="${ink}"/>
      `;
    case "qimen_bind":
      return `
        <path d="M18 18 m-10.5 0 a10.5 10.5 0 0 1 18 -7.2" fill="none" stroke="${fg}" stroke-width="1.9" stroke-linecap="round"/>
        <path d="M18 18 m10.5 0 a10.5 10.5 0 0 1 -18 7.2" fill="none" stroke="${fg}" stroke-width="1.9" stroke-linecap="round"/>
        <path d="M18 18 m-6.5 -2 a6.5 6.5 0 0 1 11.5 1" fill="none" stroke="${acc}" stroke-width="1.7" stroke-linecap="round"/>
        <path d="M18 18 m6.5 2 a6.5 6.5 0 0 1 -11.5 -1" fill="none" stroke="${acc}" stroke-width="1.7" stroke-linecap="round"/>
        <circle cx="18" cy="18" r="3" fill="${ink}"/>
        <circle cx="18" cy="18" r="1.2" fill="${acc}"/>
      `;
    case "purple_palm_thunder":
      return `
        <circle cx="9.2" cy="11.5" r="2.5" fill="${acc}" stroke="${ink}" stroke-width="1"/>
        <circle cx="26.2" cy="12" r="2.5" fill="${fg}" stroke="${ink}" stroke-width="1"/>
        <circle cx="18" cy="27.2" r="2.7" fill="${fg}" stroke="${ink}" stroke-width="1"/>
        <path d="M11.2 12 L16.2 10.2 L14.5 14.5 L23.5 12.4 L19 19 L21.8 20.5 L18 24.8" fill="none" stroke="${fg}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M11.2 12 L16.2 10.2 L14.5 14.5 L23.5 12.4 L19 19 L21.8 20.5 L18 24.8" fill="none" stroke="#fff8e8" stroke-width="0.8" stroke-linecap="round" stroke-linejoin="round"/>
      `;
    case "heaven_needle":
      return `
        <ellipse cx="18" cy="27.2" rx="8.8" ry="2.8" fill="none" stroke="${fg}" stroke-width="1.5"/>
        <path d="M19.8 5.8 L13.5 16.5 H18.2 L15.4 26.8 L22.8 14.8 H18.1 Z" fill="${fg}" stroke="${ink}" stroke-width="1.15" stroke-linejoin="round"/>
        <path d="M18.6 9.5 L15.8 15.2 H18.9 L17.3 22" fill="none" stroke="#fffaf0" stroke-width="1" stroke-linecap="round"/>
      `;
    case "thunder_pond":
      return `
        <polygon points="12.5,9 23.5,9 29,14.5 29,21.5 23.5,27 12.5,27 7,21.5 7,14.5" fill="${fg}" fill-opacity="0.28" stroke="${fg}" stroke-width="1.8"/>
        <path d="M11 18 H25 M18 11 V25" stroke="${ink}" stroke-width="1" opacity="0.5"/>
        <path d="M12.5 13.8 L16.5 16.2 L14.8 19.6 L21.2 17.5 L19.6 22.8 L24 20" fill="none" stroke="${acc}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      `;
    case "cinnabar_talisman":
      return `
        <rect x="12" y="6.2" width="12" height="23.6" rx="1.6" fill="#f5d57a" stroke="${ink}" stroke-width="1.5"/>
        <path d="M18 9.4 V25.8 M14.8 12.6 H21.2 M15.4 17 H20.6 M15.8 21.8 H20.2" stroke="${fg}" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M26.5 9.2 L28.2 7.2 M27.5 14 L30 13.6 M9.5 25.2 L7.2 26.8" stroke="${acc}" stroke-width="1.5" stroke-linecap="round"/>
      `;
    case "samadhi_ring":
      return `
        <circle cx="18" cy="18" r="10.2" fill="none" stroke="${fg}" stroke-width="2.1"/>
        <circle cx="18" cy="18" r="6" fill="none" stroke="${acc}" stroke-width="1.7"/>
        <path d="M18 5 C16.2 7.6 16.8 9.5 18 10.6 C19.2 9.5 19.8 7.6 18 5 Z" fill="${fg}" stroke="${ink}" stroke-width="0.7"/>
        <path d="M18 31 C16.2 28.4 16.8 26.5 18 25.4 C19.2 26.5 19.8 28.4 18 31 Z" fill="${fg}" stroke="${ink}" stroke-width="0.7"/>
        <path d="M5 18 C7.6 16.2 9.5 16.8 10.6 18 C9.5 19.2 7.6 19.8 5 18 Z" fill="${fg}" stroke="${ink}" stroke-width="0.7"/>
        <path d="M31 18 C28.4 16.2 26.5 16.8 25.4 18 C26.5 19.2 28.4 19.8 31 18 Z" fill="${fg}" stroke="${ink}" stroke-width="0.7"/>
        <circle cx="18" cy="18" r="2.2" fill="${acc}"/>
      `;
    case "meteor_ember":
      return `
        <path d="M26.5 7.5 Q19 10.5 13 18.5 L18 22.8 Q25 16.5 29.2 9.2 Z" fill="${acc}" fill-opacity="0.72" stroke="${fg}" stroke-width="1.2" stroke-linejoin="round"/>
        <circle cx="13.2" cy="22.8" r="5.6" fill="${fg}" stroke="${ink}" stroke-width="1.4"/>
        <circle cx="12.6" cy="23.2" r="2.6" fill="#ffeb99"/>
        <path d="M7.5 16 L9.5 14 M22 26 L24.5 24.8" stroke="${acc}" stroke-width="1.5" stroke-linecap="round"/>
      `;

    // ====== 6 心法秘术 ======
    case "sword_heart":
      return `
        <path d="M18 27.6 C10.8 23.2 7.8 18.5 8.8 13.8 C9.8 9.8 14.5 9.6 18 13.4 C21.5 9.6 26.2 9.8 27.2 13.8 C28.2 18.5 25.2 23.2 18 27.6 Z" fill="${fg}" fill-opacity="0.22" stroke="${fg}" stroke-width="1.6"/>
        <path d="M18 6.4 L20.2 11.4 L19.1 24.5 H16.9 L15.8 11.4 Z" fill="${acc}" stroke="${ink}" stroke-width="1.1"/>
        <line x1="14" y1="24.5" x2="22" y2="24.5" stroke="${ink}" stroke-width="1.6" stroke-linecap="round"/>
      `;
    case "qiankun_mind":
      return `
        <circle cx="18" cy="14" r="6.2" fill="${acc}" fill-opacity="0.28" stroke="${fg}" stroke-width="1.6"/>
        <path d="M18 9.8 A4.2 4.2 0 1 1 18 18.2 A2.1 2.1 0 0 1 18 14 A2.1 2.1 0 0 0 18 9.8 Z" fill="${fg}"/>
        <path d="M6.2 28 L13.8 17.5 L18.5 23 L22.2 18.8 L29.8 28 Z" fill="${ink}" fill-opacity="0.72" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
      `;
    case "thunder_scripture":
      return `
        <rect x="7.8" y="8.2" width="20.4" height="19.6" rx="2" fill="#f3ecd8" stroke="${ink}" stroke-width="1.5"/>
        <line x1="13" y1="8.5" x2="13" y2="27.5" stroke="${ink}" stroke-width="0.9" opacity="0.5"/>
        <line x1="23" y1="8.5" x2="23" y2="27.5" stroke="${ink}" stroke-width="0.9" opacity="0.5"/>
        <path d="M19.5 11.4 L15.2 18 H18.5 L16.6 24.8 L21.4 17 H18.1 Z" fill="${fg}" stroke="${ink}" stroke-width="0.8" stroke-linejoin="round"/>
      `;
    case "green_gourd":
      return `
        <path d="M18 6.8 Q21 5.6 22.8 7.5" fill="none" stroke="#3b7a62" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M18 8.2 C21.8 8.2 22.4 11.6 21 13.8 C20.3 14.9 20.5 15.8 21.8 16.8 C24.6 18.8 25.4 22.8 23.2 26.2 C21.4 29 14.6 29 12.8 26.2 C10.6 22.8 11.4 18.8 14.2 16.8 C15.5 15.8 15.7 14.9 15 13.8 C13.6 11.6 14.2 8.2 18 8.2 Z" fill="${fg}" fill-opacity="0.78" stroke="${ink}" stroke-width="1.4"/>
        <line x1="14.5" y1="15.8" x2="21.5" y2="15.8" stroke="${acc}" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="18" cy="22.4" r="1.8" fill="#fff5de"/>
      `;
    case "breath_harmony":
      return `
        <path d="M8.5 16 C11 8.5 22 7.5 26 14" fill="none" stroke="${fg}" stroke-width="2" stroke-linecap="round"/>
        <path d="M27.5 20 C25 27.5 14 28.5 10 22" fill="none" stroke="${acc}" stroke-width="2" stroke-linecap="round"/>
        <path d="M24 11 L26.5 14.4 L22.5 15.2" fill="none" stroke="${fg}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M12 25 L9.5 21.6 L13.5 20.8" fill="none" stroke="${acc}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="18" cy="18" r="3.4" fill="${acc}" stroke="${ink}" stroke-width="1.1"/>
      `;
    case "wind_step":
      return `
        <path d="M6.8 21.5 Q12 16.5 17 16.5 Q17.5 10.2 23.8 10.2 Q28.2 10.2 28.2 14.8 Q28.2 19 23.4 19.6 Q26.4 20.6 26.2 23.4 Q26 26.4 21.2 26.4 H10.2 Q6.2 26.4 6.8 21.5 Z" fill="${fg}" fill-opacity="0.28" stroke="${fg}" stroke-width="1.7" stroke-linejoin="round"/>
        <path d="M9.5 22.8 H19.2 M13.5 19.4 H22" stroke="${acc}" stroke-width="1.4" stroke-linecap="round"/>
      `;

    // ====== 6 合道演化（默认鎏金框） ======
    case "cyan_lotus_song":
      return `
        <path d="M18 5.8 L19.8 11.2 L19 19 H17 L16.2 11.2 Z" fill="${acc}" stroke="${ink}" stroke-width="0.9"/>
        <path d="M18 27 C12 24 8 19.8 9.2 15.4 C12.4 16.8 15.4 19.8 18 27 Z" fill="${fg}" stroke="${ink}" stroke-width="0.9"/>
        <path d="M18 27 C24 24 28 19.8 26.8 15.4 C23.6 16.8 20.6 19.8 18 27 Z" fill="${fg}" stroke="${ink}" stroke-width="0.9"/>
        <path d="M18 27.6 C14.2 22.5 14 16.4 18 12.6 C22 16.4 21.8 22.5 18 27.6 Z" fill="#5fd8d0" stroke="${ink}" stroke-width="1"/>
        <circle cx="18" cy="24.2" r="2.2" fill="${acc}"/>
      `;
    case "ten_thousand_swords":
      return `
        <path d="M18 4.8 L21.2 10.6 L19.8 24.4 H16.2 L14.8 10.6 Z" fill="${acc}" stroke="${ink}" stroke-width="1"/>
        <line x1="12" y1="24.4" x2="24" y2="24.4" stroke="${acc}" stroke-width="2.2" stroke-linecap="round"/>
        <rect x="16.8" y="24.4" width="2.4" height="5.2" fill="${fg}"/>
        <path d="M8.5 13 L8.5 23 M12.2 10 L12.2 21 M23.8 10 L23.8 21 M27.5 13 L27.5 23" stroke="${fg}" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M6.8 19 H10.2 M10.5 17 H13.8 M22.2 17 H25.5 M25.8 19 H29.2" stroke="${acc}" stroke-width="1.2" stroke-linecap="round"/>
      `;
    case "starry_array":
      return `
        <circle cx="18" cy="18" r="10.8" fill="none" stroke="${fg}" stroke-width="1.2" stroke-dasharray="2.5 2"/>
        <polygon points="18,6.8 27.6,12.4 27.6,23.6 18,29.2 8.4,23.6 8.4,12.4" fill="none" stroke="${acc}" stroke-width="1.2" opacity="0.82"/>
        <path d="M18 6.8 L27.6 23.6 L8.4 23.6 Z" fill="none" stroke="${fg}" stroke-width="1" opacity="0.65"/>
        <circle cx="18" cy="6.8" r="2" fill="${acc}"/>
        <circle cx="27.6" cy="23.6" r="1.8" fill="${acc}"/>
        <circle cx="8.4" cy="23.6" r="1.8" fill="${acc}"/>
        <circle cx="18" cy="18" r="2.8" fill="#fff3bf"/>
      `;
    case "divine_thunder_edict":
      return `
        <rect x="8.5" y="10.5" width="19" height="17" rx="2" fill="${fg}" fill-opacity="0.28" stroke="${acc}" stroke-width="1.6"/>
        <path d="M20.2 5 L12.4 16.4 H17.6 L14.4 29.8 L24 14.8 H18.8 Z" fill="${acc}" stroke="${ink}" stroke-width="1" stroke-linejoin="round"/>
        <path d="M11 19 L8 22 M25 18.5 L28.4 21.5" stroke="#d8c4ff" stroke-width="1.4" stroke-linecap="round"/>
      `;
    case "thunder_prison":
      return `
        <polygon points="18,6.5 29.2,24.5 6.8,24.5" fill="none" stroke="${fg}" stroke-width="1.7" stroke-linejoin="round"/>
        <polygon points="18,29.5 6.8,11.5 29.2,11.5" fill="none" stroke="${acc}" stroke-width="1.6" stroke-linejoin="round"/>
        <path d="M18.8 11.2 L15 18.2 H18.4 L16.8 24.4 L21 17 H17.6 Z" fill="#efe2ff" stroke="${ink}" stroke-width="0.6" stroke-linejoin="round"/>
      `;
    case "karma_lotus_fire":
      return `
        <path d="M18 5.2 C14.5 9.6 15 13 18 15 C21 13 21.5 9.6 18 5.2 Z" fill="${acc}" stroke="${ink}" stroke-width="0.9"/>
        <path d="M18 28 C10.4 25.4 6.8 20.5 8.5 14.5 C12.4 16.8 15.6 20.5 18 28 Z" fill="#e84b2c" stroke="${ink}" stroke-width="0.9"/>
        <path d="M18 28 C25.6 25.4 29.2 20.5 27.5 14.5 C23.6 16.8 20.4 20.5 18 28 Z" fill="#e84b2c" stroke="${ink}" stroke-width="0.9"/>
        <path d="M18 28.5 C13.2 23 13 16.8 18 13 C23 16.8 22.8 23 18 28.5 Z" fill="#ff9e42" stroke="${ink}" stroke-width="0.95"/>
        <circle cx="18" cy="23.5" r="2.4" fill="#fff1a8"/>
      `;

    // ====== 3 奇遇机缘 ======
    case "blood_temper":
      return `
        <path d="M18 6 L20.4 11.2 L19.2 24 H16.8 L15.6 11.2 Z" fill="#d9dfe0" stroke="${ink}" stroke-width="1.2"/>
        <line x1="13" y1="24" x2="23" y2="24" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M18 25.2 C18 25.2 14.8 28 14.8 29.8 A3.2 3.2 0 0 0 21.2 29.8 C21.2 28 18 25.2 18 25.2 Z" fill="#c93626" stroke="${ink}" stroke-width="0.9"/>
        <path d="M10.5 12 C10.5 12 8.8 14.2 8.8 15.4 A1.7 1.7 0 0 0 12.2 15.4 C12.2 14.2 10.5 12 10.5 12 Z" fill="#c93626"/>
      `;
    case "stele_rubbing":
      return `
        <path d="M11 29.5 V11 C11 8.5 14 6.5 18 6.5 C22 6.5 25 8.5 25 11 V29.5 Z" fill="#7c8582" fill-opacity="0.32" stroke="${ink}" stroke-width="1.6"/>
        <path d="M18 10.5 V24 M14.8 14.5 H21.2 M15.6 19.5 H20.4" stroke="${fg}" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="8.5" y1="29.5" x2="27.5" y2="29.5" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>
      `;
    case "pill_furnace":
      return `
        <circle cx="18" cy="12" r="5" fill="${acc}" stroke="${ink}" stroke-width="1.2"/>
        <circle cx="16.4" cy="10.4" r="1.4" fill="#fff8d6"/>
        <path d="M9.5 19.5 H26.5 L24.2 26.2 H11.8 Z" fill="${fg}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M13 26.2 L12 29.5 M23 26.2 L24 29.5" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>
      `;

    // ====== 8 周天道躯经脉 ======
    case "meridian_heart":
      return `
        <path d="M18 28.5 C10 23.2 7.5 18 8.8 13.5 C10 9.4 14.8 9.2 18 13.4 C21.2 9.2 26 9.4 27.2 13.5 C28.5 18 26 23.2 18 28.5 Z" fill="${fg}" fill-opacity="0.24" stroke="${fg}" stroke-width="1.7" stroke-linejoin="round"/>
        <circle cx="18" cy="18.2" r="4.2" fill="${acc}" stroke="${ink}" stroke-width="1.1"/>
        <circle cx="18" cy="18.2" r="1.7" fill="#fff8e3"/>
        <path d="M18 7.5 V10.8 M11 18.2 H13.8 M22.2 18.2 H25" stroke="${ink}" stroke-width="1.3" stroke-linecap="round"/>
      `;
    case "meridian_edge":
      return `
        <path d="M18 5.8 L21.4 12 L19.6 25.5 H16.4 L14.6 12 Z" fill="${fg}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
        <line x1="18" y1="8.2" x2="18" y2="23.5" stroke="#fff8e5" stroke-width="1.2" stroke-linecap="round"/>
        <path d="M10.2 16 L13.4 18 M25.8 16 L22.6 18 M11.5 26.2 H24.5" stroke="${acc}" stroke-width="1.8" stroke-linecap="round"/>
        <rect x="16.8" y="26.2" width="2.4" height="4" rx="0.7" fill="${ink}"/>
      `;
    case "meridian_armor":
      return `
        <path d="M18 6.5 L27 10.2 V18.2 C27 24.2 22.8 27.8 18 29.8 C13.2 27.8 9 24.2 9 18.2 V10.2 Z" fill="${fg}" fill-opacity="0.26" stroke="${fg}" stroke-width="1.9" stroke-linejoin="round"/>
        <path d="M18 10.2 L23.4 12.6 V17.8 C23.4 21.8 20.8 24.4 18 25.8 C15.2 24.4 12.6 21.8 12.6 17.8 V12.6 Z" fill="none" stroke="${acc}" stroke-width="1.4"/>
        <path d="M18 13 V23 M14.2 17.8 H21.8" stroke="${ink}" stroke-width="1.5" stroke-linecap="round"/>
      `;
    case "meridian_swift":
      return `
        <path d="M8 22.5 Q14 14.5 27.5 9.5" fill="none" stroke="${fg}" stroke-width="2" stroke-linecap="round"/>
        <path d="M10.5 26.8 Q17.5 20 29 17" fill="none" stroke="${acc}" stroke-width="1.7" stroke-linecap="round"/>
        <path d="M22.5 8.5 L28 9.2 L25.2 14.2" fill="none" stroke="${fg}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="9.8" cy="14" r="3" fill="${fg}" fill-opacity="0.3" stroke="${ink}" stroke-width="1.1"/>
        <path d="M7.5 14 H12.2" stroke="${acc}" stroke-width="1.3" stroke-linecap="round"/>
      `;
    case "meridian_spring":
      return `
        <path d="M18 7 C14 13 10.8 16.8 10.8 21.2 A7.2 7.2 0 0 0 25.2 21.2 C25.2 16.8 22 13 18 7 Z" fill="${fg}" fill-opacity="0.28" stroke="${fg}" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M13.5 21.8 Q16 19.6 18 21.8 T22.5 21.8" fill="none" stroke="${acc}" stroke-width="1.7" stroke-linecap="round"/>
        <circle cx="15.8" cy="17.2" r="1.4" fill="#fff8e8"/>
      `;
    case "meridian_sea":
      return `
        <circle cx="18" cy="18" r="10.4" fill="none" stroke="${fg}" stroke-width="1.6" stroke-dasharray="3.5 2"/>
        <path d="M18 9.5 C23.2 9.5 26 14 23.8 18.8 C22.2 22.4 17.5 24 14 21.8 C11.4 20.1 11.2 16.2 13.8 14.2 C16 12.6 19.4 13.4 20.2 15.8 C20.8 17.5 19.5 19.2 17.8 19" fill="none" stroke="${acc}" stroke-width="1.9" stroke-linecap="round"/>
        <circle cx="18" cy="18" r="2.2" fill="${fg}" stroke="${ink}" stroke-width="0.9"/>
      `;
    case "meridian_reroll":
      return `
        <rect x="10.5" y="10.5" width="15" height="15" rx="3" transform="rotate(45 18 18)" fill="${fg}" fill-opacity="0.2" stroke="${fg}" stroke-width="1.7"/>
        <path d="M12.5 14.2 A6.8 6.8 0 0 1 23.4 14.5" fill="none" stroke="${acc}" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M21.8 11.4 L23.8 14.9 L20 15.6" fill="none" stroke="${acc}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M23.5 21.8 A6.8 6.8 0 0 1 12.6 21.5" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linecap="round"/>
        <path d="M14.2 24.6 L12.2 21.1 L16 20.4" fill="none" stroke="${ink}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
      `;
    case "meridian_nirvana":
      return `
        <path d="M18 5.8 C14.6 10 14.8 13.4 18 16 C21.2 13.4 21.4 10 18 5.8 Z" fill="${acc}" stroke="${ink}" stroke-width="0.9"/>
        <path d="M18 28.2 C10.8 25.5 7.4 20.8 8.8 15.4 C12.5 17.5 15.4 21 18 28.2 Z" fill="${fg}" stroke="${ink}" stroke-width="0.95"/>
        <path d="M18 28.2 C25.2 25.5 28.6 20.8 27.2 15.4 C23.5 17.5 20.6 21 18 28.2 Z" fill="${fg}" stroke="${ink}" stroke-width="0.95"/>
        <circle cx="18" cy="21.5" r="3.4" fill="#fff2be" stroke="${ink}" stroke-width="1"/>
        <circle cx="18" cy="21.5" r="1.4" fill="${fg}"/>
      `;

    // ====== 10 本命法宝 ======
    case "sword_box":
      return `
        <rect x="11" y="9" width="14" height="19" rx="2.5" fill="${fg}" fill-opacity="0.26" stroke="${ink}" stroke-width="1.3"/>
        <line x1="14.5" y1="6.5" x2="14.5" y2="25" stroke="${fg}" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="18" y1="5" x2="18" y2="26" stroke="${acc}" stroke-width="2" stroke-linecap="round"/>
        <line x1="21.5" y1="6.5" x2="21.5" y2="25" stroke="${fg}" stroke-width="1.8" stroke-linecap="round"/>
        <rect x="10" y="21" width="16" height="2.8" rx="1" fill="${acc}" stroke="${ink}" stroke-width="1"/>
      `;
    case "devour_gourd":
      return `
        <circle cx="18" cy="13.5" r="4.6" fill="${fg}" stroke="${ink}" stroke-width="1.2"/>
        <circle cx="18" cy="22.8" r="7.2" fill="${fg}" stroke="${ink}" stroke-width="1.3"/>
        <path d="M13 17.5 Q18 19.2 23 17.5" fill="none" stroke="${acc}" stroke-width="2"/>
        <rect x="16.2" y="6.2" width="3.6" height="3.2" rx="0.8" fill="${acc}" stroke="${ink}" stroke-width="1"/>
        <circle cx="15.5" cy="21" r="1.4" fill="#fff5cf" opacity="0.7"/>
      `;
    case "heaven_seal":
      return `
        <path d="M12 18 L14 11 L22 11 L24 18 Z" fill="${acc}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
        <rect x="8.5" y="18" width="19" height="9" rx="1.6" fill="${fg}" stroke="${ink}" stroke-width="1.3"/>
        <line x1="12" y1="22.5" x2="24" y2="22.5" stroke="#fff6d4" stroke-width="1.6" stroke-dasharray="3 2"/>
      `;
    case "asura_banner":
      return `
        <line x1="12" y1="6" x2="12" y2="30" stroke="${ink}" stroke-width="2.1" stroke-linecap="round"/>
        <path d="M12 8 L27.5 11.5 L24 16.5 L27.5 22 L12 21 Z" fill="${fg}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
        <circle cx="18.5" cy="15.2" r="2.6" fill="${acc}" stroke="${ink}" stroke-width="0.9"/>
      `;
    case "thunder_drum":
      return `
        <circle cx="18" cy="18" r="9.6" fill="${fg}" fill-opacity="0.22" stroke="${fg}" stroke-width="2"/>
        <circle cx="18" cy="18" r="6" fill="none" stroke="${acc}" stroke-width="1.4"/>
        <path d="M19.5 10.5 L14.5 18.5 L18.2 18.5 L16.5 25.5 L22.2 17 L18.4 17 Z" fill="${acc}" stroke="${ink}" stroke-width="0.9" stroke-linejoin="round"/>
      `;
    case "frost_mirror":
      return `
        <polygon points="18,6 27.5,12 27.5,24 18,30 8.5,24 8.5,12" fill="${fg}" fill-opacity="0.28" stroke="${fg}" stroke-width="1.8"/>
        <polygon points="18,10.5 24,14.5 24,21.5 18,25.5 12,21.5 12,14.5" fill="#e6f6ff" fill-opacity="0.82" stroke="${ink}" stroke-width="1"/>
        <line x1="14" y1="14" x2="21.5" y2="21.5" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>
      `;
    case "jade_lotus_seat":
      return `
        <path d="M18 8 C14 14 14 19 18 24 C22 19 22 14 18 8 Z" fill="${fg}" stroke="${ink}" stroke-width="1.1"/>
        <path d="M10 15 C11 20 14 23 18 24 C17 19 14 16 10 15 Z" fill="${fg}" fill-opacity="0.78" stroke="${ink}" stroke-width="1"/>
        <path d="M26 15 C25 20 22 23 18 24 C19 19 22 16 26 15 Z" fill="${fg}" fill-opacity="0.78" stroke="${ink}" stroke-width="1"/>
        <ellipse cx="18" cy="26.5" rx="9" ry="2.6" fill="${acc}" stroke="${ink}" stroke-width="1.1"/>
      `;
    case "donghuang_bell":
      return `
        <path d="M18 7.2 C12.5 7.2 10.5 14 9 25 L27 25 C25.5 14 23.5 7.2 18 7.2 Z" fill="${acc}" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>
        <rect x="7.5" y="24.5" width="21" height="3.2" rx="1.2" fill="${fg}" stroke="${ink}" stroke-width="1.1"/>
        <circle cx="18" cy="17.2" r="3" fill="none" stroke="${ink}" stroke-width="1.3"/>
      `;
    case "zhuxian_scroll":
      return `
        <rect x="8.5" y="9" width="19" height="18" rx="1.8" fill="${fg}" fill-opacity="0.22" stroke="${fg}" stroke-width="1.7"/>
        <path d="M12.5 12.5 L23.5 23.5 M23.5 12.5 L12.5 23.5" stroke="${fg}" stroke-width="2.1" stroke-linecap="round"/>
        <circle cx="18" cy="18" r="2.6" fill="${acc}" stroke="${ink}" stroke-width="0.9"/>
      `;
    case "hongmeng_pagoda":
      return `
        <path d="M18 6 L20.5 11 L15.5 11 Z" fill="${acc}" stroke="${ink}" stroke-width="1"/>
        <rect x="13" y="11.5" width="10" height="4.8" rx="0.8" fill="${fg}" stroke="${ink}" stroke-width="1.1"/>
        <rect x="11" y="17" width="14" height="5" rx="0.8" fill="${acc}" stroke="${ink}" stroke-width="1.1"/>
        <rect x="8.8" y="22.8" width="18.4" height="5.5" rx="1" fill="${fg}" stroke="${ink}" stroke-width="1.2"/>
      `;
    case "treasure_skill":
      return `
        <circle cx="18" cy="18" r="10.2" fill="${fg}" fill-opacity="0.24" stroke="${acc}" stroke-width="1.8"/>
        <path d="M18 8.5 L21 15 L27.5 18 L21 21 L18 27.5 L15 21 L8.5 18 L15 15 Z" fill="${acc}" stroke="${ink}" stroke-width="1"/>
      `;

    // ====== 6 装备部位 ======
    case "equip_weapon":
      return `<path d="M25 8 L28 11 L15 24 L11 25 L12 21 Z" fill="${fg}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/><line x1="9" y1="20" x2="16" y2="27" stroke="${acc}" stroke-width="2.1" stroke-linecap="round"/>`;
    case "equip_robe":
      return `<path d="M13 8 L18 11 L23 8 L28 14 L24 17 L22 14.5 L23 28 L13 28 L14 14.5 L12 17 L8 14 Z" fill="${fg}" fill-opacity="0.72" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>`;
    case "equip_helm":
      return `<path d="M9 22 C9 13 13 9 18 9 C23 9 27 13 27 22 Z" fill="${fg}" fill-opacity="0.65" stroke="${ink}" stroke-width="1.2"/><rect x="8" y="22" width="20" height="4" rx="1.4" fill="${acc}" stroke="${ink}" stroke-width="1.1"/><circle cx="18" cy="11.5" r="2.1" fill="${acc}" stroke="${ink}" stroke-width="0.9"/>`;
    case "equip_amulet":
      return `<circle cx="18" cy="18" r="8.5" fill="none" stroke="${fg}" stroke-width="2.4"/><circle cx="18" cy="18" r="3.4" fill="${acc}" stroke="${ink}" stroke-width="1"/><line x1="18" y1="6.5" x2="18" y2="10" stroke="${ink}" stroke-width="1.5"/>`;
    case "equip_ring":
      return `<circle cx="18" cy="20" r="7.5" fill="none" stroke="${acc}" stroke-width="3"/><polygon points="18,7 22.2,11.5 18,15 13.8,11.5" fill="${fg}" stroke="${ink}" stroke-width="1"/>`;
    case "equip_boots":
      return `<path d="M12 10 L19 10 L19 20 L27 22 L27 27 L10 27 L10 19 Z" fill="${fg}" fill-opacity="0.76" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/><line x1="10" y1="24" x2="27" y2="24" stroke="${acc}" stroke-width="1.5"/>`;

    // ====== 2 特殊输出源 ======
    case "unsheathe_cleave":
      return `
        <path d="M7.5 25.5 C11 10.5 21 6.5 29.5 10.5 C21.5 12.5 15.5 17.5 11.5 28.5 Z" fill="${fg}" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M10.5 24 C13.5 14 20.5 10.2 26.5 11" fill="none" stroke="#fff7df" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M26 22 L27 24.4 L29.4 25.4 L27 26.4 L26 28.8 L25 26.4 L22.6 25.4 L25 24.4 Z" fill="${acc}"/>
      `;
    case "realm_zone":
    default:
      return `
        <circle cx="18" cy="18" r="10.2" fill="none" stroke="${fg}" stroke-width="1.6" stroke-dasharray="4 2.2"/>
        <path d="M9.5 24 L14.8 14.5 L18.8 20 L22.2 15.6 L26.5 24 Z" fill="${fg}" fill-opacity="0.45" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
        <circle cx="18" cy="10.5" r="2.2" fill="${acc}" stroke="${ink}" stroke-width="0.9"/>
      `;
  }
}

export function renderSkillIcon(id: SkillIconId, opts: SkillIconOptions = {}): string {
  const size = opts.size ?? 32;
  const isGolden =
    opts.golden ??
    (id === "cyan_lotus_song" ||
      id === "ten_thousand_swords" ||
      id === "starry_array" ||
      id === "divine_thunder_edict" ||
      id === "thunder_prison" ||
      id === "karma_lotus_fire" ||
      id === "donghuang_bell" ||
      id === "hongmeng_pagoda");
  const baseColor = opts.color ?? "#2B7A78";
  const bgFill = isGolden ? "#1e252e" : "#f7f1e2";
  const outerStroke = isGolden ? "#c89b28" : "#2f2a24";
  const innerStroke = isGolden ? "#f3d97b" : baseColor;
  const fg = isGolden ? "#e7c35d" : baseColor;
  const acc = isGolden ? "#f8e296" : "#c89624";
  const ink = isGolden ? "#0e1217" : "#221e1a";

  return `<svg class="skill-seal-svg${isGolden ? " is-golden" : ""}" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
    <rect x="1.5" y="1.5" width="33" height="33" rx="6" fill="${bgFill}" stroke="${outerStroke}" stroke-width="2"/>
    <rect x="4" y="4" width="28" height="28" rx="4" fill="none" stroke="${innerStroke}" stroke-width="1" stroke-opacity="${isGolden ? "0.78" : "0.52"}"/>
    ${getMotif(id, fg, acc, ink)}
  </svg>`;
}

export function formatDamageNum(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`;
  return Math.round(n).toLocaleString("en-US");
}

function kindBadgeLabel(entry: SkillDamageEntry): string {
  if (entry.kind === "fusion") return "合道";
  if (entry.kind === "treasure") return `法宝${entry.level}★`;
  if (entry.kind === "cleave") return "剑意";
  if (entry.kind === "zone") return "地脉";
  if (entry.maxLevel > 0 && entry.level >= entry.maxLevel) return "圆满";
  return `Lv.${Math.max(1, entry.level)}`;
}

export function renderDamageBreakdownHtml(stats: SkillDamageEntry[], maxRows = 6): string {
  if (!stats || stats.length === 0) {
    return `<div class="skill-stats-empty">尚未产生神通输出记录</div>`;
  }
  const rows = stats.slice(0, maxRows).map((entry) => {
    const isGolden = entry.kind === "fusion" || (entry.maxLevel > 0 && entry.level >= entry.maxLevel);
    const barW = Math.max(3, Math.min(100, entry.sharePct));
    const safeName = escapeAttr(entry.name);
    return `
      <div class="skill-stat-row" style="--bar-col:${entry.color}" title="${safeName}：${Math.round(entry.damage)} 伤 · DPS ${Math.round(entry.dps)} · 斩 ${entry.kills}">
        <div class="skill-stat-icon">${renderSkillIcon(entry.id, { size: 26, color: entry.color, golden: isGolden })}</div>
        <div class="skill-stat-body">
          <div class="skill-stat-top">
            <span class="skill-stat-name">${entry.name}</span>
            <span class="skill-stat-tag${isGolden ? " is-gold" : ""}">${kindBadgeLabel(entry)}</span>
            <span class="skill-stat-val">${formatDamageNum(entry.damage)} <em>${entry.sharePct.toFixed(1)}%</em></span>
          </div>
          <div class="skill-stat-track">
            <div class="skill-stat-bar" style="width:${barW.toFixed(1)}%"></div>
          </div>
          <div class="skill-stat-sub">
            <span>斩 ${entry.kills}</span>
            <span>DPS ${formatDamageNum(entry.dps)}</span>
          </div>
        </div>
      </div>
    `;
  });
  return `<div class="skill-stats-list">${rows.join("")}</div>`;
}
