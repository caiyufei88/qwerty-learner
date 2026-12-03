import styles from './petGarden.module.css'

export default function PetGardenLandscape({ level }: { level: number }) {
  return (
    <svg className={styles.landscape} viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="pet-garden-sky" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#dff4ff" />
          <stop offset=".72" stopColor="#f5f7d9" />
          <stop offset="1" stopColor="#d9ebbd" />
        </linearGradient>
        <linearGradient id="pet-garden-grass" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#b9d99a" />
          <stop offset="1" stopColor="#8fbe78" />
        </linearGradient>
        <linearGradient id="pet-garden-hill" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#c8dda7" />
          <stop offset="1" stopColor="#aecb8f" />
        </linearGradient>
        <filter id="pet-garden-soft">
          <feGaussianBlur stdDeviation="1.2" />
        </filter>
      </defs>
      <rect width="1440" height="900" fill="url(#pet-garden-sky)" />
      <circle cx="1215" cy="177" r="73" fill="#ffeaa0" opacity=".72" />
      <circle cx="1215" cy="177" r="54" fill="#ffe38a" opacity=".72" />
      <g className={styles.clouds} fill="#fff" opacity=".74" filter="url(#pet-garden-soft)">
        <path d="M96 183c10-31 55-37 73-12 18-33 74-23 77 13 34-9 62 10 62 33H73c0-19 8-30 23-34z" />
        <path d="M869 144c9-26 45-33 63-11 21-37 78-25 82 13 30-6 53 12 53 31H845c0-17 8-28 24-33z" />
        <path d="M1105 300c8-21 40-25 53-7 17-26 62-17 64 11 25-5 43 9 43 25h-178c0-14 6-24 18-29z" opacity=".62" />
      </g>
      <g className={styles.birds} fill="none" stroke="#829b82" strokeWidth="3" strokeLinecap="round" opacity=".55">
        <path d="M334 220q12-12 24 0q12-12 24 0" />
        <path d="M1037 238q9-9 18 0q9-9 18 0" />
      </g>
      <path d="M0 475Q170 328 366 454Q542 292 749 456Q941 305 1124 450Q1300 342 1440 432V900H0Z" fill="#d4e4b7" />
      <path d="M0 534Q195 392 388 514Q601 370 806 515Q1038 379 1226 507Q1348 436 1440 478V900H0Z" fill="url(#pet-garden-hill)" />
      <g opacity=".56" stroke="#a8b88c" strokeWidth="8" strokeLinecap="round">
        <path d="M55 486v100M145 468v102M235 479v90M1188 472v100M1280 454v118M1372 470v104" />
      </g>
      <g fill="#f4efd0" stroke="#c5c69e" strokeWidth="3" opacity=".85">
        <path d="M23 466l54-22 54 18v90H23z" />
        <path d="M131 456l54-20 54 20v86H131z" />
        <path d="M1150 459l53-21 53 18v91h-106z" />
        <path d="M1260 445l54-21 54 18v96h-108z" />
        <path d="M1368 458l50-18 50 20v88h-100z" />
      </g>
      <path d="M0 572Q183 534 348 567T704 555T1049 568T1440 547V900H0Z" fill="url(#pet-garden-grass)" />
      <path d="M0 693Q260 616 491 674T953 665T1440 634V900H0Z" fill="#a4ce85" opacity=".66" />
      <path d="M0 795Q255 721 490 779T970 758T1440 733V900H0Z" fill="#94c17b" opacity=".55" />
      <g opacity=".8">
        <path
          d="M108 585q4-73 13-107M121 585q18-69 41-91M117 585q-19-52-39-67"
          fill="none"
          stroke="#6eaa67"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <ellipse cx="84" cy="516" rx="22" ry="10" fill="#78b271" transform="rotate(35 84 516)" />
        <ellipse cx="157" cy="498" rx="24" ry="11" fill="#78b271" transform="rotate(-35 157 498)" />
        <ellipse cx="135" cy="480" rx="20" ry="9" fill="#85bb78" transform="rotate(-72 135 480)" />
      </g>
      <g transform="translate(1180 432)" opacity=".9">
        <path d="M62 126V55M62 81L23 48M63 98l43-44" stroke="#897b55" strokeWidth="12" strokeLinecap="round" fill="none" />
        <circle cx="24" cy="40" r="55" fill="#8db77a" />
        <circle cx="83" cy="27" r="65" fill="#97c384" />
        <circle cx="120" cy="66" r="50" fill="#85b274" />
        <circle cx="52" cy="80" r="57" fill="#91bc7d" />
        <circle cx="89" cy="17" r="7" fill="#f4d68b" />
        <circle cx="22" cy="51" r="6" fill="#f5b09c" />
        <circle cx="119" cy="60" r="7" fill="#f4d68b" />
      </g>
      <g transform="translate(1010 590)">
        <path d="M25 100h150M49 100V20h100v80M38 25h122" fill="none" stroke="#a48761" strokeWidth="13" strokeLinecap="round" />
        <path d="M45 17h108" stroke="#d5b585" strokeWidth="18" strokeLinecap="round" />
        <path d="M65 95V38M133 95V38" stroke="#d5b585" strokeWidth="8" />
        <circle cx="155" cy="51" r="17" fill="#efaa91" />
        <path d="M155 68v36" stroke="#897b55" strokeWidth="3" />
        <path d="M145 101q10 15 20 0" fill="none" stroke="#897b55" strokeWidth="4" />
      </g>
      <g transform="translate(165 656)">
        <path d="M0 65Q80 8 190 51Q145 117 31 112Z" fill="#a9d8cb" opacity=".9" />
        <path d="M25 66q56-30 122-8" fill="none" stroke="#d9eee0" strokeWidth="5" strokeLinecap="round" opacity=".75" />
        <path d="M35 41q-5-35 4-50M52 36q8-34 23-45" fill="none" stroke="#719d62" strokeWidth="5" strokeLinecap="round" />
      </g>
      <g stroke="#6f9e5e" strokeWidth="4" strokeLinecap="round">
        <path d="M351 745v-52M431 636v-42M1100 792v-54M1290 696v-49M938 825v-43M68 827v-48" />
      </g>
      <g>
        <g transform="translate(351 687)">
          <circle r="10" fill="#f4c45f" />
          <g fill="#fff6df">
            <ellipse cy="-16" rx="10" ry="16" />
            <ellipse cy="16" rx="10" ry="16" />
            <ellipse cx="-16" rx="16" ry="10" />
            <ellipse cx="16" rx="16" ry="10" />
          </g>
          <circle r="9" fill="#e6ad4e" />
        </g>
        <g transform="translate(431 590) scale(.8)">
          <g fill="#f4b2a5">
            <ellipse cy="-16" rx="10" ry="16" />
            <ellipse cy="16" rx="10" ry="16" />
            <ellipse cx="-16" rx="16" ry="10" />
            <ellipse cx="16" rx="16" ry="10" />
          </g>
          <circle r="9" fill="#e9bd5c" />
        </g>
        <g transform="translate(1100 733)">
          <g fill="#fff4dc">
            <ellipse cy="-16" rx="10" ry="16" />
            <ellipse cy="16" rx="10" ry="16" />
            <ellipse cx="-16" rx="16" ry="10" />
            <ellipse cx="16" rx="16" ry="10" />
          </g>
          <circle r="9" fill="#e9b650" />
        </g>
        <g transform="translate(1290 642) scale(.85)">
          <g fill="#eeb3c0">
            <ellipse cy="-16" rx="10" ry="16" />
            <ellipse cy="16" rx="10" ry="16" />
            <ellipse cx="-16" rx="16" ry="10" />
            <ellipse cx="16" rx="16" ry="10" />
          </g>
          <circle r="9" fill="#e6b24d" />
        </g>
        <g transform="translate(938 778) scale(.7)">
          <g fill="#f4b3a2">
            <ellipse cy="-16" rx="10" ry="16" />
            <ellipse cy="16" rx="10" ry="16" />
            <ellipse cx="-16" rx="16" ry="10" />
            <ellipse cx="16" rx="16" ry="10" />
          </g>
          <circle r="9" fill="#e6b24d" />
        </g>
        <g transform="translate(68 774) scale(.8)">
          <g fill="#fff4dc">
            <ellipse cy="-16" rx="10" ry="16" />
            <ellipse cy="16" rx="10" ry="16" />
            <ellipse cx="-16" rx="16" ry="10" />
            <ellipse cx="16" rx="16" ry="10" />
          </g>
          <circle r="9" fill="#e6b24d" />
        </g>
      </g>
      <g fill="none" stroke="#67995c" strokeWidth="4" strokeLinecap="round" opacity=".7">
        <path d="M269 839q0-23-11-35M269 839q3-28 17-40M1180 851q0-25-12-37M1180 851q4-25 17-36M519 679q0-18-9-28M519 679q3-20 12-28M1340 830q0-21-9-31M1340 830q4-22 14-30" />
      </g>
      <g className={styles.butterfly} transform="translate(890 305) rotate(12)">
        <ellipse cx="-10" cy="-7" rx="13" ry="20" fill="#f2b4a0" transform="rotate(-35)" />
        <ellipse cx="14" cy="-7" rx="13" ry="20" fill="#f2b4a0" transform="rotate(35)" />
        <ellipse cx="-10" cy="12" rx="11" ry="16" fill="#f7c5ad" transform="rotate(25)" />
        <ellipse cx="14" cy="12" rx="11" ry="16" fill="#f7c5ad" transform="rotate(-25)" />
        <path d="M2-10v29" stroke="#6e7760" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g className={styles.butterfly} transform="translate(410 375) scale(.75) rotate(-15)">
        <ellipse cx="-10" cy="-7" rx="13" ry="20" fill="#b7b3dd" transform="rotate(-35)" />
        <ellipse cx="14" cy="-7" rx="13" ry="20" fill="#b7b3dd" transform="rotate(35)" />
        <ellipse cx="-10" cy="12" rx="11" ry="16" fill="#cdc8e7" transform="rotate(25)" />
        <ellipse cx="14" cy="12" rx="11" ry="16" fill="#cdc8e7" transform="rotate(-25)" />
        <path d="M2-10v29" stroke="#6e7760" strokeWidth="3" strokeLinecap="round" />
      </g>
      {level >= 2 && (
        <g transform="translate(1020 789)" strokeLinecap="round">
          <path d="M0 22Q35-19 95 8M15 21l-8-15m30 4-4-19m28 11 10-19" fill="none" stroke="#689d61" strokeWidth="4" />
          <circle cx="6" cy="3" r="8" fill="#ffe7a2" />
          <circle cx="33" cy="-13" r="9" fill="#fac3be" />
          <circle cx="72" cy="-18" r="7" fill="#fff2d2" />
          <circle cx="101" cy="9" r="8" fill="#f3be8f" />
        </g>
      )}
      {level >= 3 && (
        <g transform="translate(1010 590)" strokeLinecap="round">
          <path d="M84 23v45m29-45v45" fill="none" stroke="#856d50" strokeWidth="3" />
          <path d="M78 69q20 6 41 0" fill="none" stroke="#e4a68d" strokeWidth="8" />
        </g>
      )}
      {level >= 4 && (
        <g transform="translate(1180 432)" fill="#f1b58a" stroke="#d2956b" strokeWidth="2">
          <circle cx="51" cy="26" r="8" />
          <circle cx="111" cy="39" r="8" />
          <circle cx="65" cy="67" r="9" />
          <circle cx="31" cy="85" r="7" />
        </g>
      )}
    </svg>
  )
}
