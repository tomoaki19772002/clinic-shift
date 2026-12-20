"use client";
import { useState, useMemo, useRef } from "react";

// ============================================================
// TYPES
// ============================================================
type Slot = "am" | "pm";
type Role =
  | "ナース"
  | "手術"
  | "検査"
  | "シュライバー①"
  | "シュライバー②"
  | "受付"
  | "レジ"
  | "手術補助"
  | "洗浄"
  | "診察"
  | "レンズ"
  | "リカバリー"
  | "シュライバー①補助"
  | "直/有"
  | "休"
  | "有休"
  | "";

type StaffType =
  | "nurse"
  | "orthoptist"
  | "medical1"
  | "medical2"
  | "medical3"
  | "medical4"
  | "medical5"
  | "medical6";

interface StaffDef {
  id: string;
  name: string;
  group: string;
  type: StaffType;
  fulltime: boolean;
  skills: Role[];
  canWash: boolean;
  fixed?: { [dow: number]: Slot[] }; // dow: 0=Sun,1=Mon,...,6=Sat
  weekShifts?: number;
}

interface Cell {
  working: boolean;
  role: Role;
  fixed?: boolean; // fixed schedule slot
}

type DaySch = { am: Cell; pm: Cell };
type Schedule = Record<string, Record<string, DaySch>>; // staffId -> dateStr -> DaySch
type PrefOff = Record<string, Array<{ ds: string; slot: Slot }>>; // 希望休み: staffId -> [{date, slot}]

// ============================================================
// CONSTANTS
// ============================================================
const DOW_JP = ["日", "月", "火", "水", "木", "金", "土"];

const HOLIDAYS = new Set([
  // 2025
  "2025-01-01", "2025-01-13", "2025-02-11", "2025-02-23", "2025-02-24",
  "2025-03-20", "2025-04-29", "2025-05-03", "2025-05-04", "2025-05-05", "2025-05-06",
  "2025-07-21", "2025-08-11", "2025-09-15", "2025-09-23", "2025-10-13",
  "2025-11-03", "2025-11-23", "2025-11-24",
  // 2026
  "2026-01-01", "2026-01-12", "2026-02-11", "2026-02-23",
  "2026-03-20", "2026-04-29", "2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06",
  "2026-07-20", "2026-08-11", "2026-09-21", "2026-09-22", "2026-09-23",
  "2026-10-12", "2026-11-03", "2026-11-23",
]);

// テーブルセル内の短縮表示名（内部ロール名はそのまま）
const ROLE_SHORT: Record<string, string> = {
  "ナース":        "ナ",
  "手術":          "手",
  "検査":          "検",
  "シュライバー①": "①",
  "シュライバー②": "②",
  "受付":          "受",
  "レジ":    "レ",
  "手術補助":      "手",
  "洗浄":          "洗",
  "診察":          "診",
  "レンズ":        "Le",
  "リカバリー":    "Rc",
  "シュライバー①補助": "①補",
  "直/有":         "直/有",
  "有休":          "有",
};

const ROLE_CLS: Record<string, string> = {
  ナース:        "bg-rose-100 text-rose-700",
  手術:          "bg-red-200 text-red-800",
  検査:          "bg-sky-100 text-sky-700",
  "シュライバー①": "bg-violet-100 text-violet-700",
  "シュライバー②": "bg-violet-200 text-violet-800",
  受付:          "bg-emerald-100 text-emerald-700",
  "レジ":  "bg-emerald-100 text-emerald-700",
  手術補助:      "bg-amber-100 text-amber-700",
  洗浄:          "bg-orange-100 text-orange-700",
  診察:          "bg-teal-100 text-teal-700",
  レンズ:        "bg-cyan-100 text-cyan-700",
  リカバリー:    "bg-lime-100 text-lime-800",
  "シュライバー①補助": "bg-fuchsia-100 text-fuchsia-700",
  "直/有":       "bg-yellow-100 text-yellow-800",
  休:            "bg-gray-100 text-gray-900",
  有休:          "bg-pink-100 text-pink-600",
  "":            "",
};

// ============================================================
// STAFF DATA
// ============================================================
const STAFF: StaffDef[] = [
  // ① ナース
  {
    id: "murata", name: "村田", type: "nurse", group: "①ナース",
    fulltime: true, skills: ["ナース", "手術", "直/有"], canWash: false,
  },
  {
    id: "hirano", name: "平野", type: "nurse", group: "①ナース",
    fulltime: false, skills: ["ナース"], canWash: false,
    // 月(1)・水(3) 午前, 火(2)・木(4) 午後
    fixed: { 1: ["am"], 3: ["am"], 2: ["pm"], 4: ["pm"] },
  },
  // ② 視能訓練士
  {
    id: "komada", name: "駒田", type: "orthoptist", group: "②視能訓練士",
    fulltime: true, skills: ["検査", "レンズ", "リカバリー"], canWash: false,
  },
  {
    id: "hasegawa", name: "長谷川", type: "orthoptist", group: "②視能訓練士",
    fulltime: true, skills: ["検査", "洗浄"], canWash: true,
  },
  {
    id: "nishibata", name: "西畠", type: "orthoptist", group: "②視能訓練士",
    fulltime: true, skills: ["検査", "洗浄"], canWash: true,
  },
  {
    id: "okamura", name: "岡村", type: "orthoptist", group: "②視能訓練士",
    fulltime: false, skills: ["検査"], canWash: false,
    // 月〜金(1-5) 午前, 木(4) 午後
    fixed: { 1: ["am"], 2: ["am"], 3: ["am"], 4: ["am", "pm"], 5: ["am"] },
  },
  // ③ 医療事務1
  {
    id: "matsunaga", name: "松永", type: "medical1", group: "③医療事務1",
    fulltime: true, skills: ["シュライバー①", "シュライバー②", "シュライバー①補助", "受付", "検査", "手術補助", "診察"], canWash: false,
  },
  {
    id: "kinoshita", name: "木下", type: "medical1", group: "③医療事務1",
    fulltime: true, skills: ["シュライバー①", "シュライバー②", "シュライバー①補助", "受付", "検査", "手術補助", "洗浄", "診察"], canWash: true,
  },
  {
    id: "ohama", name: "大濱", type: "medical1", group: "③医療事務1",
    fulltime: true, skills: ["シュライバー①", "シュライバー②", "シュライバー①補助", "受付", "検査", "手術補助", "洗浄", "診察"], canWash: true,
  },
  // ④ 医療事務2
  {
    id: "taniguchi", name: "谷口", type: "medical2", group: "④医療事務2",
    fulltime: true, skills: ["シュライバー①", "シュライバー②", "シュライバー①補助", "受付", "手術補助", "診察"], canWash: false,
  },
  // ⑤ 医療事務3
  {
    id: "watanabe", name: "渡邉", type: "medical3", group: "⑤医療事務3",
    fulltime: true, skills: ["受付", "検査", "リカバリー", "診察"], canWash: false,
  },
  {
    id: "hattori", name: "服部", type: "medical3", group: "⑤医療事務3",
    fulltime: true, skills: ["受付", "検査", "リカバリー", "診察"], canWash: false,
  },
  // ⑥ 医療事務4
  {
    id: "kasai", name: "笠井", type: "medical4", group: "⑥医療事務4",
    fulltime: false, skills: ["受付", "レジ"], canWash: false,
    weekShifts: 6,
  },
  // ⑦ 医療事務5
  {
    id: "miyamoto", name: "宮本", type: "medical5", group: "⑦医療事務5",
    fulltime: true, skills: ["診察", "洗浄", "受付", "検査", "シュライバー①", "シュライバー②"], canWash: true,
  },
  // ⑧ 医療事務6
  {
    id: "sugimoto", name: "杉本", type: "medical6", group: "⑧医療事務6",
    fulltime: true, skills: ["検査", "手術補助", "レジ", "受付", "診察"], canWash: false,
  },
];

// ============================================================
// DISPLAY ORDER (表示順)
// ============================================================
const DISPLAY_ORDER = [
  "murata", "hirano", "komada", "okamura", "hasegawa", "nishibata",
  "watanabe", "taniguchi", "matsunaga", "sugimoto", "kinoshita",
  "hattori", "ohama", "miyamoto", "kasai",
];

// ============================================================
// DATE UTILITIES
// ============================================================
function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getRange(year: number, month: number): string[] {
  const dates: string[] = [];
  const end = new Date(year, month, 15); // 15th of next month
  const cur = new Date(year, month - 1, 16); // 16th of given month
  while (cur <= end) {
    dates.push(toDateStr(new Date(cur)));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
}

function isWorkDay(ds: string, extra: Set<string> = new Set()): boolean {
  const dow = new Date(ds).getDay();
  return dow !== 0 && !HOLIDAYS.has(ds) && !extra.has(ds);
}

function hasPM(ds: string, extra: Set<string> = new Set()): boolean {
  const dow = new Date(ds).getDay();
  return isWorkDay(ds, extra) && dow !== 6; // Sat = AM only
}

// ISO week key for grouping
function weekKey(d: Date): string {
  const jan1 = new Date(d.getFullYear(), 0, 1);
  const wn = Math.ceil(((d.getTime() - jan1.getTime()) / 86400000 + jan1.getDay() + 1) / 7);
  return `${d.getFullYear()}-W${wn}`;
}

// ============================================================
// SCHEDULER — role assignment helpers
// ============================================================
function setRole(sch: Schedule, id: string, ds: string, slot: Slot, role: Role) {
  if (sch[id]?.[ds]?.[slot]) {
    sch[id][ds][slot].role = role;
  }
}

// 医療事務1 を日付・スロットで3人ローテーション
// Day+slotOffset を3で割った余りでシフトし、毎日異なる順序で役割が回るようにする
function med1Rotated(working: StaffDef[], ds: string, slot: Slot): StaffDef[] {
  const base = ["matsunaga", "kinoshita", "ohama"];
  const offset = (new Date(ds).getDate() + (slot === "pm" ? 1 : 0)) % base.length;
  const rotated = [...base.slice(offset), ...base.slice(0, offset)];
  return rotated.flatMap((id) => {
    const s = working.find((x) => x.id === id);
    return s ? [s] : [];
  });
}

function assignRegular(
  sch: Schedule,
  ds: string,
  slot: Slot,
  working: StaffDef[],
  isSat: boolean
) {
  const used = new Set<string>();

  // 役割固定スタッフ
  working.forEach((s) => {
    if (s.type === "nurse")      { setRole(sch, s.id, ds, slot, "ナース"); used.add(s.id); }
    if (s.type === "orthoptist") { setRole(sch, s.id, ds, slot, "検査");   used.add(s.id); }
    if (s.type === "medical5")   { setRole(sch, s.id, ds, slot, "診察");   used.add(s.id); }
    if (s.type === "medical4")   { setRole(sch, s.id, ds, slot, "受付");   used.add(s.id); }
  });

  // ローテーション用フェーズ (0/1/2 を日付・スロットで切り替え)
  const phase = (new Date(ds).getDate() + (slot === "pm" ? 1 : 0)) % 3;

  // シュライバー①のみの日時: 火AM(dow=2,am) / 木PM(dow=4,pm) / 土AM(dow=6,am=isSat)
  const dow = new Date(ds).getDay();
  const oneSchr = (dow === 2 && slot === "am") || (dow === 4 && slot === "pm") || dow === 6;

  // ─── 谷口・渡邉・服部 の役割マップ ───────────────────────
  // phase 0: 谷口=シュライバー①, 服部=受付
  // phase 1: 谷口=受付,           服部=検査
  // phase 2: 谷口=シュライバー①,  服部=受付
  // oneSchr時: phase!=1の谷口シュライバーはシュライバー①のまま（既に①指定）
  // phase0(非oneSchr)は②を担当してローテーション均等化
  const taniguchiRole: Role =
    phase === 1 ? "受付" :
    (phase === 0 && !oneSchr) ? "シュライバー②" :
    "シュライバー①";
  // 渡邉: 火(2)・木(4)は検査、それ以外は受付
  const watanabeRole:  Role = (dow === 2 || dow === 4) ? "検査" : "受付";
  const hattoriRole:   Role = phase === 1 ? "検査" : "受付";

  // ─── 医療事務1 の役割マップ (rotation位置 [0][1][2] に対応) ──
  // phase 0 (谷口がシュライバー②を担当): m1は シュライバー①+受付+検査
  // phase 1 (谷口が受付に回る):            m1は シュライバー①+シュライバー②(or受付)+受付
  // phase 2 (谷口がシュライバー①を担当): m1は 受付+シュライバー②(or受付)+受付
  // oneSchr=true 時: 谷口が phase0/2 でシュライバー①を担当するため m1[0] は受付に
  const m1RolesByPhase: [Role, Role, Role][] = [
    [oneSchr ? "受付" : "シュライバー①", "受付",                         "検査"],  // phase 0
    ["シュライバー①",                    oneSchr ? "受付" : "シュライバー②", "受付"],  // phase 1
    ["受付",                             oneSchr ? "受付" : "シュライバー②", "受付"],  // phase 2
  ];

  const m1    = med1Rotated(working, ds, slot);
  const taniguchi = working.find((s) => s.id === "taniguchi" && !used.has(s.id));
  const watanabe  = working.find((s) => s.id === "watanabe"  && !used.has(s.id));
  const hattori   = working.find((s) => s.id === "hattori"   && !used.has(s.id));
  const med3rest  = working.filter((s) => s.type === "medical3" && !used.has(s.id));

  if (isSat) {
    // ── 土曜: シュライバー①=1, 受付=3 ───────────────────────
    // シュライバー: フェーズに応じて谷口 or m1 先頭
    const schCand =
      (phase !== 1 && taniguchi) ? taniguchi
      : m1.find((s) => !used.has(s.id) && s.skills.includes("シュライバー①"))
      ?? taniguchi ?? undefined;
    if (schCand) { setRole(sch, schCand.id, ds, slot, "シュライバー①"); used.add(schCand.id); }

    // 受付: 3人
    [...m1, ...(taniguchi ? [taniguchi] : []), ...med3rest]
      .filter((s) => !used.has(s.id) && s.skills.includes("受付"))
      .slice(0, 3)
      .forEach((s) => { setRole(sch, s.id, ds, slot, "受付"); used.add(s.id); });

    // 土曜検査補完: 視能訓練士が2人未満なら検査スキル持ち医療事務を受付→検査に振り替え
    const kenNowSat = () => working.filter(
      (s) => s.type === "orthoptist" || sch[s.id]?.[ds]?.[slot]?.role === "検査"
    ).length;
    for (let p = 0; p < 3 && kenNowSat() < 2; p++) {
      const cand = working.find(
        (s) => ["medical1", "medical6"].includes(s.type) &&
               sch[s.id]?.[ds]?.[slot]?.role === "受付" &&
               s.skills.includes("検査")
      );
      if (!cand) break;
      setRole(sch, cand.id, ds, slot, "検査");
    }
  } else {
    // ── 平日: 3フェーズのローテーション ─────────────────────
    const m1Roles = m1RolesByPhase[phase];

    // 医療事務1 を rotation順で割り当て
    m1.forEach((s, i) => {
      if (!s || used.has(s.id)) return;
      setRole(sch, s.id, ds, slot, m1Roles[i] ?? "受付");
      used.add(s.id);
    });

    // 谷口
    if (taniguchi) { setRole(sch, taniguchi.id, ds, slot, taniguchiRole); used.add(taniguchi.id); }

    // 渡邉・服部
    if (watanabe) { setRole(sch, watanabe.id, ds, slot, watanabeRole); used.add(watanabe.id); }
    if (hattori)  { setRole(sch, hattori.id,  ds, slot, hattoriRole);  used.add(hattori.id);  }
  }

  // 欠員などで未割当の医療事務 → スキルに応じて検査 or 受付
  working
    .filter((s) => ["medical1", "medical2", "medical3", "medical6"].includes(s.type) && !used.has(s.id))
    .forEach((s) => {
      setRole(sch, s.id, ds, slot, s.skills.includes("検査") ? "検査" : "受付");
      used.add(s.id);
    });

  // シュライバーが不足なら、検査・受付役の医療事務(シュライバー技能持ち)を振り替え
  // oneSchr=true: シュライバー①のみ1人、それ以外: ①1人+②1人=計2人
  // ※振り替え後に受付が減っても、後続の受付補完ロジックが補う
  if (!isSat) {
    const isSchr = (r: string) => r === "シュライバー①" || r === "シュライバー②";
    const schr1Now = working.filter((s) => sch[s.id]?.[ds]?.[slot]?.role === "シュライバー①").length;
    const schr2Now = working.filter((s) => sch[s.id]?.[ds]?.[slot]?.role === "シュライバー②").length;
    const maxSchr = oneSchr ? 1 : 2;
    const schrNow = schr1Now + schr2Now;

    if (schrNow < maxSchr) {
      let filled = 0;
      const shortfall = maxSchr - schrNow;
      // 次に割り当てるシュライバーの種類 (①が0なら①、それ以外は②)
      const nextSchrRole = (): Role => schr1Now + filled === 0 ? "シュライバー①" : "シュライバー②";

      // 検査役から優先的に振り替え
      for (const s of working) {
        if (filled >= shortfall) break;
        if (!["medical1", "medical2"].includes(s.type)) continue;
        if (sch[s.id]?.[ds]?.[slot]?.role === "検査" && s.skills.includes("シュライバー①")) {
          setRole(sch, s.id, ds, slot, nextSchrRole());
          filled++;
        }
      }
      // まだ足りなければ受付役から振り替え
      for (const s of working) {
        if (filled >= shortfall) break;
        if (!["medical1", "medical2"].includes(s.type)) continue;
        if (sch[s.id]?.[ds]?.[slot]?.role === "受付" && s.skills.includes("シュライバー①") && !isSchr(sch[s.id]?.[ds]?.[slot]?.role ?? "")) {
          setRole(sch, s.id, ds, slot, nextSchrRole());
          filled++;
        }
      }
    }
  }

  // 受付・検査のバランス補完（ガードなしで最大5パス）
  if (!isSat) {
    const isMedFlex = (s: StaffDef) =>
      ["medical1", "medical2", "medical3", "medical6"].includes(s.type);
    const roleNow   = (id: string) => sch[id]?.[ds]?.[slot]?.role ?? "";
    const recCount  = () => working.filter((s) => roleNow(s.id) === "受付").length;
    const kenCount  = () => working.filter(
      (s) => s.type === "orthoptist" || roleNow(s.id) === "検査"
    ).length;

    for (let pass = 0; pass < 5; pass++) {
      const rec = recCount();
      const ken = kenCount();
      if (rec >= 3 && ken >= 3) break;

      if (rec < 3 && ken > 3) {
        // 検査超過 → 検査の医療事務を受付に振り替え
        const cand = working.find(
          (s) => isMedFlex(s) && roleNow(s.id) === "検査" && s.skills.includes("受付")
        );
        if (cand) setRole(sch, cand.id, ds, slot, "受付");
        else break;
      } else if (ken < 3 && rec > 3) {
        // 検査不足 → 受付超過分を検査に振り替え
        const cand = working.find(
          (s) => isMedFlex(s) && roleNow(s.id) === "受付" && s.skills.includes("検査")
        );
        if (cand) setRole(sch, cand.id, ds, slot, "検査");
        else break;
      } else {
        break; // 両方不足 or 既に条件達成 → これ以上調整不可
      }
    }
  }
}

function assignSurgery(sch: Schedule, ds: string, slot: Slot, working: StaffDef[], minRec: number) {
  const used = new Set<string>();
  const isTuePM = new Date(ds).getDay() === 2;

  // ① ナース: 村田=手術固定、平野=ナース
  working.forEach((s) => {
    if (s.type === "nurse") {
      const role: Role = s.id === "murata" ? "手術" : "ナース";
      setRole(sch, s.id, ds, slot, role);
      if (s.id === "murata") sch[s.id][ds][slot].fixed = true;
      used.add(s.id);
    }
  });

  // ② 宮本: 火午後=洗浄固定、それ以外=診察
  const miya = working.find((x) => x.id === "miyamoto" && !used.has(x.id));
  if (miya) {
    const miyaRole: Role = isTuePM ? "洗浄" : "診察";
    setRole(sch, "miyamoto", ds, slot, miyaRole);
    if (isTuePM) sch["miyamoto"][ds][slot].fixed = true;
    used.add("miyamoto");
  }

  // ③ 洗浄: 火午後=3人（宮本込み）、木午後=2人
  const washTarget = isTuePM ? 3 : 2;
  let washGot = isTuePM && miya ? 1 : 0; // 宮本が洗浄済みなら1人カウント
  const washOrder = ["hasegawa", "nishibata", "kinoshita", "ohama"];
  for (const id of washOrder) {
    if (washGot >= washTarget) break;
    const s = working.find((x) => x.id === id && !used.has(x.id));
    if (s) { setRole(sch, s.id, ds, slot, "洗浄"); used.add(s.id); washGot++; }
  }

  // ④ 手術補助: 2人 — 松永・木下・大濱・谷口・杉本 を日付でローテーション
  const surgBase = ["matsunaga", "kinoshita", "ohama", "taniguchi", "sugimoto"];
  const surgOffset = new Date(ds).getDate() % surgBase.length;
  let surgGot = 0;
  for (let i = 0; i < surgBase.length && surgGot < 2; i++) {
    const id = surgBase[(surgOffset + i) % surgBase.length];
    const s = working.find((x) => x.id === id && !used.has(x.id));
    if (s) { setRole(sch, s.id, ds, slot, "手術補助"); used.add(s.id); surgGot++; }
  }

  // ⑤ シュライバー②: 木午後のみ1人 (火午後は0人でよい)
  if (!isTuePM) {
    const schOrder = ["taniguchi", "matsunaga", "kinoshita", "ohama"];
    for (const id of schOrder) {
      const s = working.find((x) => x.id === id && !used.has(x.id));
      if (s) { setRole(sch, s.id, ds, slot, "シュライバー②"); used.add(s.id); break; }
    }
  }

  // ⑥ 受付: minRec人以上 (火午後=2, 木午後=3)
  const recOrder = ["watanabe", "hattori", "kasai", "taniguchi", "matsunaga", "kinoshita", "ohama"];
  let recGot = 0;
  for (const id of recOrder) {
    if (recGot >= minRec) break;
    const s = working.find((x) => x.id === id && !used.has(x.id));
    if (s) { setRole(sch, s.id, ds, slot, "受付"); used.add(s.id); recGot++; }
  }

  // 残り視能訓練士 → 検査
  working.forEach((s) => {
    if (!used.has(s.id) && s.type === "orthoptist") {
      setRole(sch, s.id, ds, slot, "検査");
      used.add(s.id);
    }
  });

  // 残り全員 → 受付 fallback
  working.forEach((s) => {
    if (!used.has(s.id)) {
      setRole(sch, s.id, ds, slot, "受付");
    }
  });
}

// ============================================================
// 常勤スタッフ週1枠の休み付与
// ============================================================
function assignWeeklyOff(sch: Schedule, dates: string[], clinicHols: Set<string> = new Set()) {
  const fulltimeStaff = STAFF.filter((s) => s.fulltime);

  // 週ごとの稼働スロットを収集
  const weekMap = new Map<string, Array<{ ds: string; slot: Slot }>>();
  dates.forEach((ds) => {
    if (!isWorkDay(ds, clinicHols)) return;
    const wk = weekKey(new Date(ds));
    if (!weekMap.has(wk)) weekMap.set(wk, []);
    weekMap.get(wk)!.push({ ds, slot: "am" });
    if (hasPM(ds, clinicHols)) weekMap.get(wk)!.push({ ds, slot: "pm" });
  });

  // 平野の固定スケジュール（村田の休み候補を絞るために使用）
  const hiranoFixed = STAFF.find((s) => s.id === "hirano")!.fixed!;

  let weekIdx = 0;
  weekMap.forEach((slots) => {
    fulltimeStaff.forEach((s, staffIdx) => {
      // その週にすでに休み（希望休みなど）があれば週1休みを追加しない
      // 希望休みがある週はそれが「週の休み」として機能する
      const hasOffThisWeek = slots.some(({ ds, slot }) => sch[s.id]?.[ds]?.[slot]?.working === false);
      if (hasOffThisWeek) return;

      let candidates = slots;

      if (s.id === "murata") {
        // 村田: 平野が出勤 かつ 火・木午後でない枠のみ休み可
        candidates = slots.filter(({ ds, slot }) => {
          const dow = new Date(ds).getDay();
          if ((dow === 2 || dow === 4) && slot === "pm") return false;
          return (hiranoFixed[dow] ?? []).includes(slot);
        });
      }

      // 木曜日は全員出勤のため、平野以外は木曜をオフ候補から除外
      if (s.id !== "hirano") {
        candidates = candidates.filter(({ ds }) => new Date(ds).getDay() !== 4);
      }

      // 必須職種（視能訓練士・ナース）が0人になるスロットは休み候補から除外
      // 希望休みで同職種が既に休んでいる日に重ならないようにする
      if (s.type === "orthoptist" || s.type === "nurse") {
        candidates = candidates.filter(({ ds, slot }) => {
          const othersWorking = STAFF.filter(
            (x) => x.type === s.type && x.id !== s.id && sch[x.id]?.[ds]?.[slot]?.working
          );
          return othersWorking.length >= 1;
        });
      }

      if (candidates.length === 0) return;

      const idx = (staffIdx + weekIdx) % candidates.length;
      const { ds, slot } = candidates[idx];
      sch[s.id][ds][slot] = { working: false, role: "休" };
    });
    weekIdx++;
  });

  // 第2パス: 月内合計休みがweek数に満たない人を別週で補完（週0→別週2を許容）
  const numWeeks = weekMap.size;
  const weeksList = Array.from(weekMap.values());

  fulltimeStaff.forEach((s, staffIdx) => {
    // 現在のシフト月内の合計休み枠数を数える
    const totalOff = () => dates.filter((ds) => {
      if (!isWorkDay(ds, clinicHols)) return false;
      return (sch[s.id]?.[ds]?.am?.working === false) || (sch[s.id]?.[ds]?.pm?.working === false);
    }).length;

    if (totalOff() >= numWeeks) return;

    const needed = numWeeks - totalOff();
    let added = 0;

    for (let wIdx = 0; wIdx < weeksList.length && added < needed; wIdx++) {
      const wSlots = weeksList[wIdx];
      // この週に既に休みがある週はスキップ（1週最大2休みで十分なので既存1休みの週は追加しない）
      const hasOffThisWeek = wSlots.some(({ ds, slot }) => sch[s.id]?.[ds]?.[slot]?.working === false);
      if (hasOffThisWeek) continue;

      // 同じフィルタリングを適用
      let cands = wSlots;
      if (s.id === "murata") {
        cands = cands.filter(({ ds, slot }) => {
          const dow = new Date(ds).getDay();
          if ((dow === 2 || dow === 4) && slot === "pm") return false;
          return (hiranoFixed[dow] ?? []).includes(slot);
        });
      }
      if (s.id !== "hirano") {
        cands = cands.filter(({ ds }) => new Date(ds).getDay() !== 4);
      }
      if (s.type === "orthoptist" || s.type === "nurse") {
        cands = cands.filter(({ ds, slot }) => {
          const others = STAFF.filter(
            (x) => x.type === s.type && x.id !== s.id && sch[x.id]?.[ds]?.[slot]?.working
          );
          return others.length >= 1;
        });
      }
      if (cands.length === 0) continue;

      const idx = (staffIdx + wIdx + added) % cands.length;
      const { ds, slot } = cands[idx];
      sch[s.id][ds][slot] = { working: false, role: "休" };
      added++;
    }
  });
}

// ============================================================
// MAIN GENERATOR
// ============================================================
function generate(year: number, month: number, prefOff: PrefOff = {}, clinicHols: Set<string> = new Set()): Schedule {
  const sch: Schedule = {};
  STAFF.forEach((s) => { sch[s.id] = {}; });
  const dates = getRange(year, month);

  // Step 1: 勤務可否を設定
  dates.forEach((ds) => {
    const d = new Date(ds);
    const dow = d.getDay();
    const work = isWorkDay(ds, clinicHols);
    const pm = hasPM(ds, clinicHols);

    STAFF.forEach((s) => {
      let amW = false, pmW = false;
      let amF = false, pmF = false;

      if (work) {
        if (s.fixed) {
          const slots = s.fixed[dow] ?? [];
          amW = slots.includes("am");
          pmW = pm && slots.includes("pm");
          amF = amW;
          pmF = pmW;
        } else if (s.fulltime) {
          amW = true;
          pmW = pm;
        }
        // weekShifts (笠井) は後で処理
      }

      sch[s.id][ds] = {
        am: { working: amW, role: "", fixed: amF },
        pm: { working: pmW, role: "", fixed: pmF },
      };
    });
  });

  // Step 2: 笠井の週6枠を割り当て (午前優先)
  const weekSlots: Record<string, Array<{ ds: string; slot: Slot }>> = {};
  dates.forEach((ds) => {
    if (!isWorkDay(ds, clinicHols)) return;
    const d = new Date(ds);
    const dow = d.getDay();
    const wk = weekKey(d);
    if (!weekSlots[wk]) weekSlots[wk] = [];
    weekSlots[wk].push({ ds, slot: "am" });
    if (dow !== 6) weekSlots[wk].push({ ds, slot: "pm" });
  });

  let kasaiWeekIdx = 0;
  Object.values(weekSlots).forEach((slots) => {
    // 笠井: 火曜日午後は固定休みなので除外
    const kasaiSlots = slots.filter(({ ds, slot }) => !(new Date(ds).getDay() === 2 && slot === "pm"));
    let count = 0;

    // 木曜日は午前・午後ともに必ず出勤
    kasaiSlots.filter(({ ds }) => new Date(ds).getDay() === 4).forEach(({ ds, slot }) => {
      sch["kasai"][ds][slot].working = true;
      count++;
    });

    // 残り枠: 日付ごとにグループ化し、週ごとに開始曜日をずらしてランダム性を付与
    // 各日内はPM→AMの順で入れてAM/PMバランスを保つ
    const rest = kasaiSlots.filter(({ ds }) => new Date(ds).getDay() !== 4);
    const byDate: Record<string, Array<{ ds: string; slot: Slot }>> = {};
    rest.forEach(({ ds, slot }) => {
      if (!byDate[ds]) byDate[ds] = [];
      byDate[ds].push({ ds, slot });
    });
    const days = Object.keys(byDate).sort();
    const startIdx = kasaiWeekIdx % Math.max(days.length, 1);
    const rotatedDays = [...days.slice(startIdx), ...days.slice(0, startIdx)];

    const interleaved: Array<{ ds: string; slot: Slot }> = [];
    rotatedDays.forEach((d) => {
      const pms = byDate[d].filter((x) => x.slot === "pm");
      const ams = byDate[d].filter((x) => x.slot === "am");
      interleaved.push(...pms, ...ams);
    });

    interleaved.forEach(({ ds, slot }) => {
      if (count >= 6) return;
      sch["kasai"][ds][slot].working = true;
      count++;
    });

    kasaiWeekIdx++;
  });

  // Step 2.5: 希望休みを先に確定（週1休み付与の前に適用することで重複を防ぐ）
  Object.entries(prefOff).forEach(([staffId, offSlots]) => {
    offSlots.forEach(({ ds, slot }) => {
      if (sch[staffId]?.[ds]) {
        sch[staffId][ds][slot] = { working: false, role: "休" };
      }
    });
  });

  // Step 2.6: 常勤スタッフに週1枠の休みを付与
  // 希望休みで既に休みがある週はスキップ → 希望休み = その週の週1休みとして機能
  assignWeeklyOff(sch, dates, clinicHols);

  // Step 3: 役割を割り当て
  dates.forEach((ds) => {
    if (!isWorkDay(ds, clinicHols)) return;
    const d = new Date(ds);
    const dow = d.getDay();
    const isSat = dow === 6;

    const getWorking = (slot: Slot) =>
      STAFF.filter((s) => sch[s.id]?.[ds]?.[slot]?.working);

    // 午前 (全営業日)
    const isSurgeryAM = false; // 午前は手術なし
    assignRegular(sch, ds, "am", getWorking("am"), isSat);

    // 午後 (土曜以外)
    if (!isSat) {
      const isSurgeryPM = dow === 2 || dow === 4; // 火(2)・木(4)
      if (isSurgeryPM) {
        // 火午後: 受付最低2人 / 木午後: 受付最低3人
        assignSurgery(sch, ds, "pm", getWorking("pm"), dow === 4 ? 3 : 2);
      } else {
        assignRegular(sch, ds, "pm", getWorking("pm"), false);
      }
    }
    void isSurgeryAM; // suppress unused warning
  });

  // Step 3.5: シュライバー週次上限（谷口・木下・松永・大濱は最大5枠/週）
  {
    const SCHR_CAP_IDS: Record<string, number> = { taniguchi: 5, matsunaga: 5, kinoshita: 5, ohama: 5 };
    const isSchrRole = (r: string) => r === "シュライバー①" || r === "シュライバー②";

    const wkDatesMap: Record<string, string[]> = {};
    dates.forEach((ds) => {
      if (!isWorkDay(ds, clinicHols)) return;
      const wk = weekKey(new Date(ds));
      if (!wkDatesMap[wk]) wkDatesMap[wk] = [];
      wkDatesMap[wk].push(ds);
    });

    Object.values(wkDatesMap).forEach((wkDates) => {
      Object.entries(SCHR_CAP_IDS).forEach(([id, cap]) => {
        const schrSlots: Array<{ ds: string; slot: Slot }> = [];
        wkDates.forEach((ds) => {
          const dow = new Date(ds).getDay();
          const slots: Slot[] = dow === 6 ? ["am"] : ["am", "pm"];
          slots.forEach((slot) => {
            const cell = sch[id]?.[ds]?.[slot];
            if (cell?.working && isSchrRole(cell.role) && !cell.fixed) {
              schrSlots.push({ ds, slot });
            }
          });
        });
        // 上限超過分を受付に変換
        if (schrSlots.length > cap) {
          schrSlots.slice(cap).forEach(({ ds, slot }) => {
            setRole(sch, id, ds, slot, "受付");
          });
        }
      });
    });
  }

  // Step 3.6: シュライバー①②均等化（松永・木下・大濱・谷口）
  {
    const EQUALIZE_IDS = ["matsunaga", "kinoshita", "ohama", "taniguchi"];
    // 均等化対象: oneSchrでなく手術でもないスロット
    const isEqualizableSlot = (ds: string, slot: Slot): boolean => {
      const dow = new Date(ds).getDay();
      if (dow === 6) return false;                         // 土曜(oneSchr)
      if (dow === 2 && slot === "am") return false;        // 火AM(oneSchr)
      if (dow === 2 && slot === "pm") return false;        // 火PM(手術)
      if (dow === 4 && slot === "pm") return false;        // 木PM(手術②のみ)
      return true;
    };

    EQUALIZE_IDS.forEach((id) => {
      const s1: Array<{ ds: string; slot: Slot }> = [];
      const s2: Array<{ ds: string; slot: Slot }> = [];

      dates.forEach((ds) => {
        if (!isWorkDay(ds, clinicHols)) return;
        const dow = new Date(ds).getDay();
        const slots: Slot[] = dow === 6 ? ["am"] : ["am", "pm"];
        slots.forEach((slot) => {
          if (!isEqualizableSlot(ds, slot)) return;
          const cell = sch[id]?.[ds]?.[slot];
          if (!cell?.working || cell.fixed) return;
          if (cell.role === "シュライバー①") s1.push({ ds, slot });
          if (cell.role === "シュライバー②") s2.push({ ds, slot });
        });
      });

      // ①が多い場合: 後ろから②に変換
      while (s1.length > s2.length + 1) {
        const entry = s1.pop();
        if (!entry) break;
        setRole(sch, id, entry.ds, entry.slot, "シュライバー②");
        s2.push(entry);
      }
      // ②が多い場合: 後ろから①に変換
      while (s2.length > s1.length + 1) {
        const entry = s2.pop();
        if (!entry) break;
        setRole(sch, id, entry.ds, entry.slot, "シュライバー①");
        s1.push(entry);
      }
    });
  }

  // Step 4: 固定役割の上書き（ロールアサイン後に適用）
  dates.forEach((ds) => {
    if (!isWorkDay(ds, clinicHols)) return;
    const dow = new Date(ds).getDay();

    // 杉本: 午後に受付が割り当てられている場合は検査に変換（受付業務なし）
    if (sch["sugimoto"]?.[ds]?.pm?.working && sch["sugimoto"]?.[ds]?.pm?.role === "受付") {
      setRole(sch, "sugimoto", ds, "pm", "検査");
    }

    // 駒田: 火曜日午後はレンズ固定
    if (dow === 2 && sch["komada"]?.[ds]?.pm?.working) {
      setRole(sch, "komada", ds, "pm", "レンズ");
      sch["komada"][ds]["pm"].fixed = true;
    }
  });

  // Step 5: レジ配分（月水木金PM・火土AMのみ、渡邉・服部は週2枠優先、他は均等配分）
  {
    // レジ対象スロット: 月水木金PM + 火土AM
    const isRejiTargetSlot = (ds: string, slot: Slot): boolean => {
      const dow = new Date(ds).getDay();
      if (slot === "pm") return [1, 3, 4, 5].includes(dow);
      if (slot === "am") return dow === 2 || dow === 6;
      return false;
    };

    const REJI_PRIORITY = ["watanabe", "hattori"]; // 週2枠優先
    const REJI_OTHERS   = ["matsunaga", "kinoshita", "ohama", "taniguchi"]; // 均等配分
    const REJI_ALL      = [...REJI_PRIORITY, ...REJI_OTHERS];
    const rejiCounts: Record<string, number> = {};
    REJI_ALL.forEach((id) => { rejiCounts[id] = 0; });

    // 週ごとのターゲットスロットを収集
    const weekTargetSlots: Record<string, Array<{ ds: string; slot: Slot }>> = {};
    dates.forEach((ds) => {
      if (!isWorkDay(ds, clinicHols)) return;
      const wk = weekKey(new Date(ds));
      if (!weekTargetSlots[wk]) weekTargetSlots[wk] = [];
      const dow = new Date(ds).getDay();
      const slots: Slot[] = dow === 6 ? ["am"] : ["am", "pm"];
      slots.forEach((slot) => {
        if (isRejiTargetSlot(ds, slot)) weekTargetSlots[wk].push({ ds, slot });
      });
    });

    Object.values(weekTargetSlots).forEach((targetSlots) => {
      const assignedSlots = new Set<string>();

      // 1. 渡邉・服部それぞれ週2枠（対象スロットで受付の枠から優先割り当て）
      REJI_PRIORITY.forEach((id) => {
        let count = 0;
        for (const { ds, slot } of targetSlots) {
          if (count >= 2) break;
          const key = `${ds}-${slot}`;
          if (assignedSlots.has(key)) continue;
          const cell = sch[id]?.[ds]?.[slot];
          if (cell?.working && cell.role === "受付") {
            setRole(sch, id, ds, slot, "レジ");
            rejiCounts[id]++;
            assignedSlots.add(key);
            count++;
          }
        }
      });

      // 2. 残り対象スロットをOTHERSに均等配分（グローバル最小カウント優先）
      for (const { ds, slot } of targetSlots) {
        const key = `${ds}-${slot}`;
        if (assignedSlots.has(key)) continue;
        const candidates = REJI_OTHERS
          .filter((id) => {
            const cell = sch[id]?.[ds]?.[slot];
            return cell?.working && cell.role === "受付";
          })
          .sort((a, b) => rejiCounts[a] - rejiCounts[b]);
        if (candidates.length > 0) {
          setRole(sch, candidates[0], ds, slot, "レジ");
          rejiCounts[candidates[0]]++;
          assignedSlots.add(key);
        }
      }
    });
  }

  return sch;
}

// ============================================================
// VALIDATION
// ============================================================
interface Warning {
  ds: string;
  slot: Slot;
  msg: string;
}

function validate(sch: Schedule, dates: string[]): Warning[] {
  const warns: Warning[] = [];

  dates.forEach((ds) => {
    if (!isWorkDay(ds)) return;
    const d = new Date(ds);
    const dow = d.getDay();
    const slots: Slot[] = dow === 6 ? ["am"] : ["am", "pm"];

    slots.forEach((slot) => {
      const working = STAFF.filter((s) => sch[s.id]?.[ds]?.[slot]?.working);
      const roleOf = (id: string) => sch[id]?.[ds]?.[slot]?.role ?? "";
      const isTuePM  = dow === 2 && slot === "pm";
      const isThuPM  = dow === 4 && slot === "pm";
      const isSurgery = isTuePM || isThuPM;

      // ナース最低1人
      const nurses = working.filter((s) => s.type === "nurse");
      if (nurses.length === 0) warns.push({ ds, slot, msg: "ナース0人（最低1人必要）" });

      if (isSurgery) {
        // 手術午後ルール: 火午後=洗浄3人、木午後=洗浄2人
        const wash = working.filter((s) => roleOf(s.id) === "洗浄");
        const washMin = isTuePM ? 3 : 2;
        if (wash.length < washMin) warns.push({ ds, slot, msg: `洗浄係${wash.length}人（${washMin}人必要）` });

        const surg = working.filter((s) => roleOf(s.id) === "手術補助");
        if (surg.length < 2) warns.push({ ds, slot, msg: `手術補助${surg.length}人（2人必要）` });

        // 火午後はシュライバー0人でOK、木午後はシュライバー②1人以上必要
        const schr2 = working.filter((s) => roleOf(s.id) === "シュライバー②");
        if (!isTuePM && schr2.length < 1) warns.push({ ds, slot, msg: "シュライバー②0人（1人必要）" });

        const rec = working.filter((s) => roleOf(s.id) === "受付");
        // 受付は最低2人（レジは別途1名）
        if (rec.length < 2) warns.push({ ds, slot, msg: `受付${rec.length}人（2人必要）` });
        if (isTuePM && rec.length > 2) warns.push({ ds, slot, msg: `受付${rec.length}人（2人固定）` });
      } else {
        // 通常ルール: 受付2人以上
        const orthos = working.filter((s) => s.type === "orthoptist");
        if (orthos.length === 0) warns.push({ ds, slot, msg: "視能訓練士0人（最低1人必要）" });

        const kensakei = working.filter(
          (s) => s.type === "orthoptist" || roleOf(s.id) === "検査"
        );
        if (kensakei.length < 3) warns.push({ ds, slot, msg: `視能+検査${kensakei.length}人（3〜5人必要）` });

        const rec = working.filter((s) => roleOf(s.id) === "受付");
        if (rec.length < 2) warns.push({ ds, slot, msg: `受付${rec.length}人（2人以上必要）` });

        // oneSchr日時(火AM/木PM/土AM)はシュライバー①1人、それ以外は①+②合計2人
        const schrDow = new Date(ds).getDay();
        const isOneSchrSlot = (schrDow === 2 && slot === "am") || (schrDow === 4 && slot === "pm") || schrDow === 6;
        const schrMin = isOneSchrSlot ? 1 : 2;
        const schr1v = working.filter((s) => roleOf(s.id) === "シュライバー①");
        const schr2v = working.filter((s) => roleOf(s.id) === "シュライバー②");
        const schrTotal = schr1v.length + schr2v.length;
        // シュライバー①は必ず1人以上
        if (schr1v.length < 1) warns.push({ ds, slot, msg: `シュライバー①0人（1人必要）` });
        if (!isOneSchrSlot && schrTotal < 2) warns.push({ ds, slot, msg: `シュライバー①+②合計${schrTotal}人（2人必要）` });
      }
    });
  });

  return warns;
}

// ============================================================
// UI COMPONENT
// ============================================================
type ColDef = {
  ds: string;
};

// localStorage キー
function storageKey(y: number, m: number) { return `shift-${y}-${m}`; }

function saveToStorage(y: number, m: number, s: Schedule) {
  try { localStorage.setItem(storageKey(y, m), JSON.stringify(s)); } catch {}
}
function loadFromStorage(y: number, m: number): Schedule | null {
  try {
    const raw = localStorage.getItem(storageKey(y, m));
    return raw ? (JSON.parse(raw) as Schedule) : null;
  } catch { return null; }
}

export default function ShiftPage() {
  const [year, setYear]   = useState(2026);
  const [month, setMonth] = useState(5);
  const [sch, setSch]     = useState<Schedule>(() => loadFromStorage(2026, 5) ?? generate(2026, 5));
  const [modal, setModal] = useState<{ staffId: string; ds: string; slot: Slot } | null>(null);
  const [prefOff, setPrefOff] = useState<PrefOff>({});
  const [prefMode, setPrefMode] = useState(false);
  // 有休残: 月ごとに保持（未編集の月は従来の共通値をフォールバック表示）
  const [paidLeaveLegacy] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem("paidLeave") ?? "{}") as Record<string, string>; } catch { return {}; }
  });
  const [paidLeaveByMonth, setPaidLeaveByMonth] = useState<Record<string, Record<string, string>>>(() => {
    try { return JSON.parse(localStorage.getItem("paidLeaveByMonth") ?? "{}") as Record<string, Record<string, string>>; } catch { return {}; }
  });
  const ymKey = `${year}-${String(month).padStart(2, "0")}`;
  const paidLeave: Record<string, string> = { ...paidLeaveLegacy, ...(paidLeaveByMonth[ymKey] ?? {}) };
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showWarns, setShowWarns] = useState(false);
  const [clinicHolidays, setClinicHolidays] = useState<Set<string>>(() => {
    try {
      const arr = JSON.parse(localStorage.getItem("clinicHolidays") ?? "[]") as string[];
      return new Set(arr);
    } catch { return new Set(); }
  });
  const [clinicHolMode, setClinicHolMode] = useState(false);
  const [savedMonths, setSavedMonths] = useState<Set<string>>(() => {
    // 保存済みキー一覧を初期化
    const keys = new Set<string>();
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k?.startsWith("shift-")) keys.add(k);
      }
    } catch {}
    return keys;
  });

  const dates = useMemo(() => getRange(year, month), [year, month]);
  const warns  = useMemo(() => validate(sch, dates), [sch, dates]);

  // 列定義: 日付1つにつき1列（AM/PMは縦積みで表示）
  const cols = useMemo<ColDef[]>(() => dates.map((ds) => ({ ds })), [dates]);


  // 年月切替: 保存済みがあれば読込、なければ新規生成
  function handleYearChange(y: number) {
    setYear(y);
    setSch(loadFromStorage(y, month) ?? generate(y, month, {}, clinicHolidays));
    setShowWarns(false);
  }
  function handleMonthChange(m: number) {
    setMonth(m);
    setSch(loadFromStorage(year, m) ?? generate(year, m, {}, clinicHolidays));
    setShowWarns(false);
  }

  function handlePaidLeaveChange(staffId: string, value: string) {
    const next = { ...paidLeaveByMonth, [ymKey]: { ...(paidLeaveByMonth[ymKey] ?? {}), [staffId]: value } };
    setPaidLeaveByMonth(next);
    try { localStorage.setItem("paidLeaveByMonth", JSON.stringify(next)); } catch {}
  }

  function handleGenerate() {
    setSch(generate(year, month, {}, clinicHolidays));
    setShowWarns(false);
  }

  // ③ 希望休みを反映してシフト再編成
  function handlePrefRegenerate() {
    setSch(generate(year, month, prefOff, clinicHolidays));
    setShowWarns(false);
    setPrefMode(false);
  }

  function toggleClinicHoliday(ds: string) {
    setClinicHolidays((prev) => {
      const next = new Set(prev);
      if (next.has(ds)) { next.delete(ds); } else { next.add(ds); }
      try { localStorage.setItem("clinicHolidays", JSON.stringify(Array.from(next))); } catch {}
      return next;
    });
  }

  // 希望休みのオン/オフ切り替え
  function togglePrefOff(staffId: string, ds: string, slot: Slot) {
    if (!isWorkDay(ds)) return;
    if (new Date(ds).getDay() === 6 && slot === "pm") return;
    setPrefOff((prev) => {
      const current = prev[staffId] ?? [];
      const idx = current.findIndex((x) => x.ds === ds && x.slot === slot);
      return {
        ...prev,
        [staffId]: idx >= 0
          ? [...current.slice(0, idx), ...current.slice(idx + 1)]
          : [...current, { ds, slot }],
      };
    });
  }

  // 希望休みに登録されているか判定
  function isPrefOff(staffId: string, ds: string, slot: Slot): boolean {
    return (prefOff[staffId] ?? []).some((x) => x.ds === ds && x.slot === slot);
  }

  // 希望休みをすべてクリア
  function clearPrefOff() {
    setPrefOff({});
    setPrefMode(false);
  }

  // JSONファイルとしてエクスポート（USBメモリー等への保存用）
  function handleExport() {
    const data = { year, month, schedule: sch, prefOff };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shift-${year}-${String(month).padStart(2, "0")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // JSONファイルをインポート（他端末からの持ち込み用）
  function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string);
        if (data.schedule && typeof data.year === "number" && typeof data.month === "number") {
          setYear(data.year);
          setMonth(data.month);
          setSch(data.schedule as Schedule);
          if (data.prefOff) setPrefOff(data.prefOff as PrefOff);
          setShowWarns(false);
          alert(`${data.year}年${data.month}月のシフトを読み込みました。`);
        } else {
          alert("シフトデータの形式が正しくありません。");
        }
      } catch {
        alert("ファイルの読み込みに失敗しました。");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  function handleSave() {
    saveToStorage(year, month, sch);
    setSavedMonths((prev) => new Set(prev).add(storageKey(year, month)));
    alert(`${year}年${month}月のシフトを保存しました。`);
  }

  const isSaved = savedMonths.has(storageKey(year, month));

  function applyRole(role: Role) {
    if (!modal) return;
    const { staffId, ds, slot } = modal;
    setSch((prev) => {
      const n: Schedule = JSON.parse(JSON.stringify(prev));
      if (role === "休" || role === "有休") {
        n[staffId][ds][slot] = { working: false, role, fixed: false };
      } else {
        n[staffId][ds][slot] = { working: true, role, fixed: false };
      }
      return n;
    });
    setModal(null);
  }

  const modalStaff = modal ? STAFF.find((s) => s.id === modal.staffId) ?? null : null;
  const modalCell  = modal
    ? sch[modal.staffId]?.[modal.ds]?.[modal.slot] ?? null
    : null;

  // 期間表示文字列
  const periodLabel = (() => {
    const endM = month === 12 ? 1 : month + 1;
    const endY = month === 12 ? year + 1 : year;
    return `${year}年${month}月16日 〜 ${endY}年${endM}月15日`;
  })();

  return (
    <div className="flex flex-col" style={{ height: "100dvh" }}>
      {/* ── ヘッダー ── */}
      <header className="flex-shrink-0 bg-slate-800 text-white px-4 py-2 flex items-center gap-2 flex-wrap print:hidden">
        <h1 className="text-sm font-bold mr-1">🏥 クリニックシフト表</h1>

        <select
          value={year}
          onChange={(e) => handleYearChange(Number(e.target.value))}
          className="bg-white text-slate-800 text-sm px-1.5 py-0.5 rounded"
        >
          {[2025, 2026, 2027].map((y) => (
            <option key={y} value={y}>{y}年</option>
          ))}
        </select>

        <select
          value={month}
          onChange={(e) => handleMonthChange(Number(e.target.value))}
          className="bg-white text-slate-800 text-sm px-1.5 py-0.5 rounded"
        >
          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
            <option key={m} value={m}>{m}月</option>
          ))}
        </select>

        <button
          onClick={handleGenerate}
          className="bg-blue-500 hover:bg-blue-400 active:bg-blue-600 px-3 py-1 rounded text-sm font-bold"
        >
          ①シフト生成
        </button>

        <button
          onClick={() => { setPrefMode((v) => !v); setClinicHolMode(false); }}
          className={`px-3 py-1 rounded text-sm font-bold ${
            prefMode
              ? "bg-orange-500 hover:bg-orange-400 ring-2 ring-white"
              : "bg-orange-600 hover:bg-orange-500"
          }`}
        >
          {prefMode ? "希望休み設定中…" : "②希望休み設定"}
        </button>

        <button
          onClick={() => { setClinicHolMode((v) => !v); setPrefMode(false); }}
          className={`px-3 py-1 rounded text-sm font-bold ${
            clinicHolMode
              ? "bg-red-600 hover:bg-red-500 ring-2 ring-white"
              : "bg-red-700 hover:bg-red-600"
          }`}
        >
          {clinicHolMode ? "独自休日設定中…" : "独自休日設定"}
        </button>

        <button
          onClick={handlePrefRegenerate}
          className="bg-teal-600 hover:bg-teal-500 active:bg-teal-700 px-3 py-1 rounded text-sm font-bold"
        >
          ③再編成
        </button>

        <button
          onClick={handleSave}
          className="bg-green-600 hover:bg-green-500 active:bg-green-700 px-3 py-1 rounded text-sm font-bold"
        >
          保存
        </button>

        <span className="text-slate-400 text-xs hidden sm:inline">
          {periodLabel}{isSaved ? " 💾" : ""}
        </span>

        <button
          onClick={() => setShowWarns((v) => !v)}
          className={`px-3 py-1 rounded text-sm ml-1 ${
            warns.length > 0 ? "bg-red-500 hover:bg-red-400" : "bg-slate-600 hover:bg-slate-500"
          }`}
        >
          ルール確認 {warns.length > 0 ? `⚠ ${warns.length}件` : "✓"}
        </button>

        <button
          onClick={handleExport}
          className="bg-amber-600 hover:bg-amber-500 active:bg-amber-700 px-3 py-1 rounded text-sm font-bold"
          title="シフトデータをJSONファイルとして保存します"
        >
          書出し
        </button>

        <button
          onClick={() => fileInputRef.current?.click()}
          className="bg-purple-600 hover:bg-purple-500 active:bg-purple-700 px-3 py-1 rounded text-sm font-bold"
          title="保存したJSONファイルを読み込みます"
        >
          読込み
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          className="hidden"
          onChange={handleImport}
        />

        <button
          onClick={() => window.print()}
          className="ml-auto bg-slate-600 hover:bg-slate-500 px-3 py-1 rounded text-sm"
        >
          印刷
        </button>
      </header>

      {/* ── 希望休み設定モードバー ── */}
      {prefMode && (
        <div className="flex-shrink-0 bg-orange-100 border-b border-orange-300 px-4 py-2 flex items-center gap-3 print:hidden">
          <span className="text-orange-800 font-bold text-sm">🟠 希望休み設定中</span>
          <span className="text-orange-700 text-xs">セルをタップ → 希望休みのオン/オフ</span>
          <button
            onClick={clearPrefOff}
            className="ml-auto text-xs bg-white border border-orange-400 text-orange-700 px-2 py-0.5 rounded hover:bg-orange-50"
          >
            すべてクリア
          </button>
          <button
            onClick={() => setPrefMode(false)}
            className="text-xs bg-orange-600 text-white px-3 py-0.5 rounded hover:bg-orange-500"
          >
            設定完了
          </button>
        </div>
      )}

      {/* ── 独自休日設定モードバー ── */}
      {clinicHolMode && (
        <div className="flex-shrink-0 bg-red-100 border-b border-red-300 px-4 py-2 flex items-center gap-3 print:hidden">
          <span className="text-red-800 font-bold text-sm">🔴 独自休日設定中</span>
          <span className="text-red-700 text-xs">日付ヘッダーをタップ → 独自休日のオン/オフ（黒塗り）</span>
          {clinicHolidays.size > 0 && (
            <span className="text-red-600 text-xs font-bold">{clinicHolidays.size}日設定中</span>
          )}
          <button
            onClick={() => { setClinicHolidays(new Set()); try { localStorage.removeItem("clinicHolidays"); } catch {} }}
            className="ml-auto text-xs bg-white border border-red-400 text-red-700 px-2 py-0.5 rounded hover:bg-red-50"
          >
            すべてクリア
          </button>
          <button
            onClick={() => setClinicHolMode(false)}
            className="text-xs bg-red-600 text-white px-3 py-0.5 rounded hover:bg-red-500"
          >
            設定完了
          </button>
        </div>
      )}

      {/* ── 警告パネル ── */}
      {showWarns && warns.length > 0 && (
        <div className="flex-shrink-0 bg-red-50 border-b border-red-200 px-4 py-2 max-h-32 overflow-y-auto print:hidden">
          <p className="text-red-700 font-bold text-xs mb-1">⚠ ルール違反 {warns.length}件</p>
          <ul className="text-xs text-red-600 space-y-0.5">
            {warns.map((w, i) => {
              const d = new Date(w.ds);
              return (
                <li key={i}>
                  {d.getMonth() + 1}/{d.getDate()}({DOW_JP[d.getDay()]})&nbsp;
                  {w.slot === "am" ? "午前" : "午後"}: {w.msg}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* ── 凡例 ── */}
      <div className="flex-shrink-0 flex items-center gap-2 px-4 py-1.5 bg-white border-b flex-wrap print:hidden">
        <span className="text-slate-500 text-xs">凡例:</span>
        {Object.entries(ROLE_CLS)
          .filter(([k]) => k !== "")
          .map(([role, cls]) => (
            <span key={role} className={`text-xs px-1.5 py-0.5 rounded ${cls}`}>
              {role}
            </span>
          ))}
        <span className="text-slate-400 text-xs ml-2">P=パート　●=固定シフト</span>
      </div>

      {/* ── テーブル ── */}
      <div className="flex-1 overflow-auto print:overflow-visible print:flex-none print:w-auto">
        <table className="border-collapse text-xs" style={{ minWidth: "max-content" }}>
          <thead className="sticky top-0 z-20">
            <tr>
              <th colSpan={2} className="sticky left-0 z-30 bg-slate-700 text-white border border-slate-600 px-3 py-1 text-left whitespace-nowrap">
                氏名
              </th>
              {cols.map(({ ds }) => {
                const d    = new Date(ds);
                const dow  = d.getDay();
                const hol  = HOLIDAYS.has(ds);
                const cHol = clinicHolidays.has(ds);
                const work = isWorkDay(ds, clinicHolidays);
                const bg  =
                  cHol                      ? "bg-gray-900 cursor-pointer"
                  : !work || hol || dow === 0 ? "bg-red-700"
                  : dow === 6               ? "bg-blue-700"
                                            : clinicHolMode ? "bg-slate-700 cursor-pointer hover:bg-red-800"
                                            : "bg-slate-700";
                return (
                  <th
                    key={ds}
                    onClick={clinicHolMode && dow !== 0 && !hol ? () => toggleClinicHoliday(ds) : undefined}
                    className={`${bg} text-white border border-slate-600 text-center px-1 py-1 whitespace-nowrap select-none`}
                  >
                    <div className="text-xs">{d.getMonth() + 1}/{d.getDate()}</div>
                    <div className="text-xs opacity-75">({DOW_JP[dow]}){hol ? "祝" : cHol ? "休" : ""}</div>
                  </th>
                );
              })}
              <th className="bg-amber-700 text-white border border-slate-600 text-center px-1 py-1 whitespace-nowrap">
                <div className="text-xs">有休</div>
                <div className="text-xs">残</div>
              </th>
            </tr>
          </thead>

          <tbody>
            {DISPLAY_ORDER.flatMap((sid) => {
              const staff = STAFF.find((s) => s.id === sid);
              if (!staff) return [];
              return ((staff) => {
                const renderCell = (ds: string, slot: Slot, ci: number) => {
                  const dow = new Date(ds).getDay();
                  const hol = HOLIDAYS.has(ds);
                  const cHol = clinicHolidays.has(ds);
                  const work = isWorkDay(ds, clinicHolidays);
                  if (!work) {
                    return <td key={ci} className={`holiday-black border border-slate-200 ${hol || dow === 0 || cHol ? "bg-black" : "bg-slate-100"}`} />;
                  }
                  if (slot === "pm" && dow === 6) {
                    return <td key={ci} className="border border-slate-200 bg-slate-50" />;
                  }

                  const pref = isPrefOff(staff.id, ds, slot);

                  // 希望休み設定モード: クリックで希望休みをトグル
                  if (prefMode) {
                    return (
                      <td
                        key={ci}
                        onClick={() => togglePrefOff(staff.id, ds, slot)}
                        className={`border border-slate-200 text-center cursor-pointer select-none px-1 py-0.5 relative min-w-[48px] font-bold transition-colors ${
                          pref
                            ? "bg-orange-300 text-orange-900"
                            : "bg-white text-slate-300 hover:bg-orange-50"
                        }`}
                        title={`${staff.name} ${ds} ${slot === "am" ? "午前" : "午後"}${pref ? "（希望休み）" : ""}`}
                      >
                        {pref ? "希" : ""}
                      </td>
                    );
                  }

                  const cell = sch[staff.id]?.[ds]?.[slot];
                  if (!cell) return <td key={ci} className="border border-slate-200 bg-slate-50" />;
                  const cls = cell.working
                    ? ROLE_CLS[cell.role] ?? "bg-white text-slate-600"
                    : ROLE_CLS[cell.role] ?? "bg-gray-100 text-gray-900";
                  return (
                    <td
                      key={ci}
                      onClick={() => setModal({ staffId: staff.id, ds, slot })}
                      className={`${cls} border border-slate-200 text-center cursor-pointer select-none px-1 py-0.5 relative min-w-[48px] font-bold`}
                      title={`${staff.name} ${ds} ${slot === "am" ? "午前" : "午後"}`}
                    >
                      {cell.working
                        ? (ROLE_SHORT[cell.role] ?? cell.role) || "○"
                        : (
                          <>
                            <span className="print:hidden">{cell.role || "休"}</span>
                            <span className="hidden print:inline">{pref ? "希" : (cell.role || "休")}</span>
                          </>
                        )
                      }
                      {cell.fixed && cell.working && (
                        <span className="absolute top-0 right-0 text-amber-500 leading-none" style={{ fontSize: "7px" }}>●</span>
                      )}
                      {/* 希望休み登録済みのバッジ（通常モード時） */}
                      {pref && (
                        <span className="absolute top-0 left-0 text-orange-500 leading-none font-bold" style={{ fontSize: "7px" }}>希</span>
                      )}
                    </td>
                  );
                };

                return [
                  // 午前行
                  <tr key={`${staff.id}-am`} className="hover:bg-blue-50 staff-divider am-row">
                    <td rowSpan={2} className="sticky left-0 z-10 bg-white border border-slate-200 px-2 py-0.5 font-medium whitespace-nowrap align-middle min-w-[72px]">
                      {staff.name}
                      {!staff.fulltime && <span className="ml-1 text-slate-400 text-xs">P</span>}
                    </td>
                    <td className="sticky left-[73px] z-10 bg-slate-50 border border-slate-200 px-1 text-center text-xs font-semibold text-slate-600 whitespace-nowrap select-none">
                      午前
                    </td>
                    {cols.map(({ ds }, ci) => renderCell(ds, "am", ci))}
                    <td rowSpan={2} className="border border-amber-200 bg-amber-50 text-center align-middle print:bg-white" style={{ minWidth: "36px", width: "36px" }}>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={paidLeave[staff.id] ?? ""}
                        onChange={e => handlePaidLeaveChange(staff.id, e.target.value)}
                        className="w-full text-center text-xs font-bold bg-transparent border-none outline-none print:hidden"
                        style={{ minWidth: 0 }}
                      />
                      <span className="hidden print:inline text-xs font-bold">{paidLeave[staff.id] ?? ""}</span>
                    </td>
                  </tr>,
                  // 午後行
                  <tr key={`${staff.id}-pm`} className="hover:bg-blue-50">
                    <td className="sticky left-[73px] z-10 bg-slate-100 border border-slate-200 px-1 text-center text-xs font-semibold text-slate-500 whitespace-nowrap select-none">
                      午後
                    </td>
                    {cols.map(({ ds }, ci) => renderCell(ds, "pm", ci))}
                  </tr>,
                ];
              })(staff);
            })}

            {/* ── 集計行: 受付人数（受付+レジ）── */}
            <tr key="sum-rec-am" className="staff-divider am-row">
              <td rowSpan={2} className="sticky left-0 z-10 bg-slate-100 border border-slate-300 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap align-middle text-slate-700 min-w-[72px]">
                受付人数
              </td>
              <td className="sticky left-[73px] z-10 bg-slate-50 border border-slate-300 px-1 text-center text-xs font-semibold text-slate-600 whitespace-nowrap select-none">
                午前
              </td>
              {cols.map(({ ds }) => {
                if (!isWorkDay(ds, clinicHolidays)) return <td key={ds} className="bg-black border border-slate-300" />;
                const count = STAFF.filter((s) => {
                  const cell = sch[s.id]?.[ds]?.am;
                  return cell?.working === true && (cell.role === "受付" || cell.role === "レジ");
                }).length;
                const hl = count <= 2 ? "bg-orange-200 text-orange-900" : "bg-slate-100 text-slate-800";
                return (
                  <td key={ds} className={`text-center text-[11px] font-bold border border-slate-300 ${hl}`}>
                    {count || ""}
                  </td>
                );
              })}
              <td rowSpan={4} className="border border-amber-200 bg-amber-50" />
            </tr>
            <tr key="sum-rec-pm">
              <td className="sticky left-[73px] z-10 bg-slate-100 border border-slate-300 px-1 text-center text-xs font-semibold text-slate-500 whitespace-nowrap select-none">
                午後
              </td>
              {cols.map(({ ds }) => {
                if (!isWorkDay(ds, clinicHolidays)) return <td key={ds} className="bg-black border border-slate-300" />;
                if (!hasPM(ds, clinicHolidays)) return <td key={ds} className="bg-slate-200 border border-slate-300" />;
                const count = STAFF.filter((s) => {
                  const cell = sch[s.id]?.[ds]?.pm;
                  return cell?.working === true && (cell.role === "受付" || cell.role === "レジ");
                }).length;
                const hl = count <= 2 ? "bg-orange-200 text-orange-900" : "bg-slate-100 text-slate-800";
                return (
                  <td key={ds} className={`text-center text-[11px] font-bold border border-slate-300 ${hl}`}>
                    {count || ""}
                  </td>
                );
              })}
            </tr>

            {/* ── 集計行: 検査人数 ── */}
            <tr key="sum-ken-am" className="staff-divider am-row">
              <td rowSpan={2} className="sticky left-0 z-10 bg-teal-50 border border-slate-300 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap align-middle text-teal-800 min-w-[72px]">
                検査人数
              </td>
              <td className="sticky left-[73px] z-10 bg-teal-50 border border-slate-300 px-1 text-center text-xs font-semibold text-teal-700 whitespace-nowrap select-none">
                午前
              </td>
              {cols.map(({ ds }) => {
                if (!isWorkDay(ds, clinicHolidays)) return <td key={ds} className="bg-black border border-slate-300" />;
                const count = STAFF.filter((s) => {
                  const cell = sch[s.id]?.[ds]?.am;
                  return cell?.working === true && cell.role === "検査";
                }).length;
                const hl = count <= 2 ? "bg-red-200 text-red-900" : "bg-teal-50 text-teal-800";
                return (
                  <td key={ds} className={`text-center text-[11px] font-bold border border-slate-300 ${hl}`}>
                    {count || ""}
                  </td>
                );
              })}
            </tr>
            <tr key="sum-ken-pm">
              <td className="sticky left-[73px] z-10 bg-teal-100 border border-slate-300 px-1 text-center text-xs font-semibold text-teal-600 whitespace-nowrap select-none">
                午後
              </td>
              {cols.map(({ ds }) => {
                if (!isWorkDay(ds, clinicHolidays)) return <td key={ds} className="bg-black border border-slate-300" />;
                if (!hasPM(ds, clinicHolidays)) return <td key={ds} className="bg-teal-100 border border-slate-300" />;
                const count = STAFF.filter((s) => {
                  const cell = sch[s.id]?.[ds]?.pm;
                  return cell?.working === true && cell.role === "検査";
                }).length;
                const hl = count <= 2 ? "bg-red-200 text-red-900" : "bg-teal-50 text-teal-800";
                return (
                  <td key={ds} className={`text-center text-[11px] font-bold border border-slate-300 ${hl}`}>
                    {count || ""}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>

      {/* ── 編集モーダル ── */}
      {modal && modalStaff && modalCell && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={() => setModal(null)}
        >
          <div
            className="bg-white rounded-xl shadow-2xl p-4 w-56"
            onClick={(e) => e.stopPropagation()}
          >
            {/* タイトル */}
            <div className="font-bold text-sm mb-0.5">{modalStaff.name}</div>
            <div className="text-xs text-slate-500 mb-3">
              {(() => {
                const d = new Date(modal.ds);
                return `${d.getMonth() + 1}/${d.getDate()}(${DOW_JP[d.getDay()]}) ${
                  modal.slot === "am" ? "午前" : "午後"
                }`;
              })()}
              {modalCell.fixed && (
                <span className="ml-2 text-amber-600">● 固定シフト</span>
              )}
            </div>

            {/* 役割ボタン */}
            <div className="space-y-1.5">
              {(modalStaff.skills as Role[]).flatMap((role): Role[] =>
                role === "受付" && ["matsunaga","kinoshita","ohama","taniguchi","watanabe","hattori"].includes(modalStaff.id)
                  ? ["受付", "レジ"]
                  : [role]
              ).map((role) => (
                <button
                  key={role}
                  onClick={() => applyRole(role)}
                  className={`w-full text-left px-3 py-2 rounded text-sm transition-opacity ${
                    ROLE_CLS[role] ?? "bg-slate-100"
                  } ${
                    modalCell.role === role && modalCell.working
                      ? "ring-2 ring-slate-500 font-bold"
                      : ""
                  }`}
                >
                  {role}
                  {modalCell.role === role && modalCell.working ? " ✓" : ""}
                </button>
              ))}

              {/* 有休 */}
              <button
                onClick={() => applyRole("有休")}
                className={`w-full text-left px-3 py-2 rounded text-sm ${ROLE_CLS["有休"]} ${
                  !modalCell.working && modalCell.role === "有休" ? "ring-2 ring-slate-500 font-bold" : ""
                }`}
              >
                有休{!modalCell.working && modalCell.role === "有休" ? " ✓" : ""}
              </button>

              {/* 休み */}
              <button
                onClick={() => applyRole("休")}
                className={`w-full text-left px-3 py-2 rounded text-sm ${ROLE_CLS["休"]} ${
                  !modalCell.working && modalCell.role !== "有休" ? "ring-2 ring-slate-500 font-bold" : ""
                }`}
              >
                休（不在）{!modalCell.working && modalCell.role !== "有休" ? " ✓" : ""}
              </button>
            </div>

            <button
              onClick={() => setModal(null)}
              className="mt-3 w-full px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded text-xs"
            >
              キャンセル
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
