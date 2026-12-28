import type { MemberAssignment, Patrol, Role, ScoutStage } from '../src/shared/types.ts';

export interface ImportedMemberSeed {
  num: string;
  fullName: string;
  phone: string;
  joinDate: string;
  stage: ScoutStage;
  troopId: string;
  patrolId: string | null;
  role: Role;
  scoutRank: string;
  jobTitle: string;
  inMusicTeam: boolean;
  musicRole: Role | null;
  musicInstrument: string;
  musicLevel: string;
}

export const IMPORTED_PATROLS_SEED: Array<Omit<Patrol, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'patrol-namir',
    troopId: 'troop-fityan',
    name: 'طليعة النمر',
    motto: '',
    leaderId: 'imp-M-006',
    viceLeaderId: 'imp-M-013',
    secretaryId: 'imp-M-029',
    treasurerId: null,
    photoUrl: null,
  },
  {
    id: 'patrol-fahd',
    troopId: 'troop-fityan',
    name: 'طليعة الفهد',
    motto: '',
    leaderId: 'imp-M-018',
    viceLeaderId: 'imp-M-015',
    secretaryId: 'imp-M-016',
    treasurerId: 'imp-M-023',
    photoUrl: null,
  },
  {
    id: 'patrol-shaheen',
    troopId: 'troop-fityan',
    name: 'طليعة الشاهين',
    motto: '',
    leaderId: 'imp-M-007',
    viceLeaderId: 'imp-M-012',
    secretaryId: 'imp-M-028',
    treasurerId: 'imp-M-030',
    photoUrl: null,
  },
  {
    id: 'patrol-qirsh',
    troopId: 'troop-mutaqadim',
    name: 'طليعة القرش',
    motto: '',
    leaderId: 'imp-M-00010',
    viceLeaderId: 'imp-M-00003',
    secretaryId: 'imp-M-00011',
    treasurerId: 'imp-m-00015',
    photoUrl: null,
  },
  {
    id: 'patrol-anaconda',
    troopId: 'troop-mutaqadim',
    name: 'طليعة الاناكوندا',
    motto: '',
    leaderId: 'imp-M-00001',
    viceLeaderId: 'imp-M-00013',
    secretaryId: 'imp-m-00020',
    treasurerId: 'imp-M-00009',
    photoUrl: null,
  },
  {
    id: 'patrol-haitham',
    troopId: 'troop-jawala',
    name: 'رهط الهيثم',
    motto: '',
    leaderId: 'imp-m-000001',
    viceLeaderId: null,
    secretaryId: null,
    treasurerId: null,
    photoUrl: null,
  },
];

// All 83 real members extracted verbatim from all-scout-members-export_388f32a9.pdf
export const IMPORTED_MEMBERS_SEED: ImportedMemberSeed[] = [
  // 1-11
  { num: 'M-017', fullName: 'إبراهيم الحموي', phone: '0941512501', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-namir', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة النمر', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-000003', fullName: 'احسان الرحمون', phone: '0951548368', joinDate: '2026-12-01', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: 'patrol-haitham', role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو ب رهط الهيثم', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-00002', fullName: 'احمد جنيات', phone: '936128101', joinDate: '2021-01-01', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: null, role: 'MEMBER', scoutRank: 'كشاف متقدم', jobTitle: 'عضو', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'طنبور', musicLevel: 'beginners' },
  { num: 'm-000021', fullName: 'احمد قاسم', phone: '0960623421', joinDate: '2026-12-25', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-000024', fullName: 'احمد مشتنتف', phone: '0938469300', joinDate: '2026-12-28', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-000002', fullName: 'احمد مفلح', phone: '0954170501', joinDate: '2026-12-01', stage: 'ASHBAL', troopId: 'troop-ashbal', patrolId: null, role: 'TROOP_LEADER', scoutRank: 'جوال', jobTitle: 'قائد فرقة الاشبال', inMusicTeam: true, musicRole: 'TRAINER', musicInstrument: 'ترمبون', musicLevel: 'first' },
  { num: 'M-003', fullName: 'أمجد العجمي', phone: '0993423574', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-namir', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'كشاف', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-022', fullName: 'امير غالي', phone: '0935901293', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-fahd', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة الفهد', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-000010', fullName: 'ايهم الاخرس', phone: '0992671055', joinDate: '2026-12-25', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو بالفوج', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-032', fullName: 'ايهم الحموي', phone: '0953418861', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-shaheen', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة الشاهين', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-00007', fullName: 'بشر طليمات', phone: '939845356', joinDate: '2025-09-29', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-qirsh', role: 'MEMBER', scoutRank: 'كشاف متقدم', jobTitle: 'عضو', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'صنج طبل', musicLevel: 'first' },
  // 12-23
  { num: 'm-000006', fullName: 'تمام نشيواتي', phone: '', joinDate: '2026-12-01', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'GROUP_LEADER', scoutRank: 'رواد', jobTitle: 'قائد عشيرة الجوالة و مرشد', inMusicTeam: true, musicRole: 'TROOP_LEADER', musicInstrument: 'بارتون', musicLevel: 'first' },
  { num: 'm-00020', fullName: 'جلال السباعي', phone: '0982898367', joinDate: '2018-01-01', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-anaconda', role: 'SECRETARY', scoutRank: 'كشاف متقدم', jobTitle: 'أمين سر طليعة الاناكوندا', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'الترومبيت', musicLevel: 'first' },
  { num: 'm-000019', fullName: 'جنيد دعاس', phone: '0997067712', joinDate: '2026-12-25', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-009', fullName: 'جهاد الجندي', phone: '0992258510', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: null, role: 'MEMBER', scoutRank: '', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-034', fullName: 'جهاد قطيش', phone: '', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-namir', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة النمر', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-024', fullName: 'حازم الاخرس', phone: '0967578900', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-fahd', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة الفهد', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-006', fullName: 'حازم الشيخ سليمان', phone: '0945354834', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-namir', role: 'PATROL_LEADER', scoutRank: 'كشاف فتى', jobTitle: 'عريف طليعة النمر', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-00011', fullName: 'حليم الحموي', phone: '932965951', joinDate: '2024-01-01', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-qirsh', role: 'SECRETARY', scoutRank: 'كشاف متقدم', jobTitle: 'أمين سر طليعة القرش', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'باريتون', musicLevel: 'second' },
  { num: 'm-000011', fullName: 'حمزة النعمان', phone: '0939898661', joinDate: '2026-12-25', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو بالفوج', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-025', fullName: 'راكان رجوب', phone: '0983723603', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: null, role: 'MEMBER', scoutRank: '', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-015', fullName: 'رامي الفاخوري', phone: '0949252559', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-fahd', role: 'VICE_PATROL_LEADER', scoutRank: 'كشاف فتى', jobTitle: 'نائب عريف طليعة الفهد', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'طنبور', musicLevel: '' },
  { num: 'm-00018', fullName: 'زيد القصير', phone: '0980744996', joinDate: '2024-04-16', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-anaconda', role: 'SECRETARY', scoutRank: 'كشاف متقدم', jobTitle: 'أمين سر طليعة الاناكوندا', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'طبل', musicLevel: 'first' },
  // 24-35
  { num: 'm-000004', fullName: 'شمس طبارة', phone: '0943569458', joinDate: '2026-12-01', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: 'patrol-haitham', role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو طليعة الهيثم', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'صنج', musicLevel: '' },
  { num: 'm-000012', fullName: 'صهيب بحلاق', phone: '0983673991', joinDate: '2026-12-25', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو بالفوج', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'طبل', musicLevel: 'first' },
  { num: 'M-031', fullName: 'طلال طليمات', phone: '0958241176', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-fahd', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة الفهد', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-038', fullName: 'عادل دياب', phone: '', joinDate: '2026-11-29', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: null, role: 'VICE_LEADER', scoutRank: 'جوال', jobTitle: 'نائب قائد فرقة ومسؤول علاقات عامة', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-000022', fullName: 'عبد الباري مندو', phone: '0930948566', joinDate: '2026-12-25', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: '', musicLevel: '' },
  { num: 'm-000017', fullName: 'عبد الحفيظ شمس الدين', phone: '0936562005', joinDate: '2026-12-25', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-035', fullName: 'عبد الرحمن غزول', phone: '0944848414', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-namir', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة النمر', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-023', fullName: 'عبد الرحيم كاخيا', phone: '0967884356', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-fahd', role: 'TREASURER', scoutRank: 'كشاف فتى', jobTitle: 'محاسب طليعة الفهد', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-030', fullName: 'عبدالاله الاخرس', phone: '0968590978', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-shaheen', role: 'TREASURER', scoutRank: 'كشاف فتى', jobTitle: 'محاسب طليعة الشاهين', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-00009', fullName: 'عبيدة طليمات', phone: '945176648', joinDate: '2025-09-29', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-anaconda', role: 'TREASURER', scoutRank: 'كشاف متقدم', jobTitle: 'محاسب طليعة الاناكوندا', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'باريتون', musicLevel: 'second' },
  { num: 'M-00001', fullName: 'عزيز سكاف', phone: '0963258741', joinDate: '2024-12-01', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-anaconda', role: 'PATROL_LEADER', scoutRank: 'كشاف متقدم', jobTitle: 'مساعد أمين سر الفوج / عريف الاناكوندا', inMusicTeam: true, musicRole: 'TRAINER', musicInstrument: 'طنبور', musicLevel: 'first' },
  { num: 'M-00005', fullName: 'علاء طعمة', phone: '995393841', joinDate: '2020-01-01', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-anaconda', role: 'MEMBER', scoutRank: 'كشاف متقدم', jobTitle: 'عضو', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'باريتون', musicLevel: 'first' },
  // 36-47
  { num: 'M-00003', fullName: 'عمر حسن اغا', phone: '930734843', joinDate: '2019-03-11', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-qirsh', role: 'VICE_PATROL_LEADER', scoutRank: 'كشاف متقدم', jobTitle: 'نائب عريف طليعة القرش', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'باريتون', musicLevel: 'beginners' },
  { num: 'm-000007', fullName: 'عمران اللوش', phone: '0949042293', joinDate: '2026-12-02', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: null, role: 'VICE_LEADER', scoutRank: 'جوال', jobTitle: 'نائب قائد فرقة المتقدم', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'كورنيت', musicLevel: 'first' },
  { num: 'm-000005', fullName: 'عمرو الصوفي', phone: '0960941216', joinDate: '2026-12-01', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: 'patrol-haitham', role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو طليعة الهيثم', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-00014', fullName: 'عمرو طعمة', phone: '0997038743', joinDate: '2019-08-10', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-anaconda', role: 'MEMBER', scoutRank: 'كشاف متقدم', jobTitle: 'عضو', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'باريتون', musicLevel: 'first' },
  { num: 'M-00008', fullName: 'عمرو طليمات', phone: '939845356', joinDate: '2025-09-29', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-qirsh', role: 'MEMBER', scoutRank: 'كشاف متقدم', jobTitle: 'عضو', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'طنبور', musicLevel: 'beginners' },
  { num: 'M-014', fullName: 'غانم الحجحاج', phone: '0946548280', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-namir', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة النمر', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-018', fullName: 'غزوان قباقيبو', phone: '0933073381', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-fahd', role: 'PATROL_LEADER', scoutRank: 'كشاف فتى', jobTitle: 'عريف طليعة الفهد', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-00013', fullName: 'غيث مغربل', phone: '995771217', joinDate: '2021-01-01', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-anaconda', role: 'VICE_PATROL_LEADER', scoutRank: 'كشاف متقدم', jobTitle: 'نائب عريف طليعة الاناكوندا', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'باريتون', musicLevel: 'first' },
  { num: 'M-012', fullName: 'فاتح السيد سليمان', phone: '0983678716', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-shaheen', role: 'VICE_PATROL_LEADER', scoutRank: 'كشاف فتى', jobTitle: 'نائب عريف طليعة الشاهين', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-019', fullName: 'فارس الجندي', phone: '0947884636', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: null, role: 'MEMBER', scoutRank: '', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-00004', fullName: 'فاروق الرفاعي', phone: '937555261', joinDate: '2025-10-30', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-anaconda', role: 'MEMBER', scoutRank: 'كشاف متقدم', jobTitle: 'عضو', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'طنبور', musicLevel: 'beginners' },
  { num: 'M-013', fullName: 'فالح السيد سليمان', phone: '0998514978', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-namir', role: 'VICE_PATROL_LEADER', scoutRank: 'كشاف فتى', jobTitle: 'نائب عريف طليعة النمر', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  // 48-59
  { num: 'M-036', fullName: 'قصي الحبال', phone: '0935048351', joinDate: '2026-07-15', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: null, role: 'ASSISTANT_LEADER', scoutRank: 'جوال', jobTitle: 'مساعد قائد / أمين سر', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-026', fullName: 'كرم الجمعة', phone: '0932161858', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-shaheen', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة الشاهين', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-000013', fullName: 'كرم رجوب', phone: '0933231981', joinDate: '2026-12-25', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'VICE_LEADER', scoutRank: 'رائد', jobTitle: 'مرشد و نائب فرقة', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-016', fullName: 'كرم شاهين', phone: '0945723045', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-fahd', role: 'SECRETARY', scoutRank: 'كشاف فتى', jobTitle: 'أمين سر طليعة الفهد', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-008', fullName: 'كريم توكل', phone: '', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-shaheen', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة الشاهين', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-000020', fullName: 'ليث الاخرس', phone: '0945745275', joinDate: '2026-12-25', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-007', fullName: 'مالك الحبال', phone: '0980571408', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-shaheen', role: 'PATROL_LEADER', scoutRank: 'كشاف فتى', jobTitle: 'عريف طليعة الشاهين', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-000014', fullName: 'مالك الشغري', phone: '0932176262', joinDate: '2026-12-25', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'طنبور', musicLevel: 'first' },
  { num: 'm-00015', fullName: 'مبشر اتاسي', phone: '0968522039', joinDate: '2025-06-15', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-qirsh', role: 'TREASURER', scoutRank: 'كشاف متقدم', jobTitle: 'محاسب طليعة القرش', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-029', fullName: 'مجتبى توكل', phone: '0932857149', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-namir', role: 'SECRETARY', scoutRank: 'كشاف فتى', jobTitle: 'أمين سر طليعة النمر', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-000023', fullName: 'مجد مغربل', phone: '0932274739', joinDate: '2026-12-25', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-002', fullName: 'محمد الراعي', phone: '', joinDate: '2026-11-21', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: null, role: 'TROOP_LEADER', scoutRank: 'جوال', jobTitle: 'قائد فرقة الفتيان', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'ترومبيت و طنبور', musicLevel: '' },
  // 60-71
  { num: 'm-00019', fullName: 'محمد خالد البواب', phone: '0986908675', joinDate: '2023-05-20', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-qirsh', role: 'MEMBER', scoutRank: 'كشاف متقدم', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-021', fullName: 'محمد صباغ', phone: '0940583421', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-fahd', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة الفهد', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-000015', fullName: 'محمد صريع', phone: '0930775220', joinDate: '2026-12-25', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-00016', fullName: 'محمد علي عبد المولى', phone: '0955753072', joinDate: '2023-04-10', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-qirsh', role: 'MEMBER', scoutRank: 'كشاف متقدم', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-020', fullName: 'محمد لقمان الصفوة', phone: '0953449526', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-shaheen', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة الشاهين', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-00008', fullName: 'محمد معصراني', phone: '0996023781', joinDate: '2015-07-24', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: null, role: 'TROOP_LEADER', scoutRank: 'جوال', jobTitle: 'قائد فرقة المتقدم', inMusicTeam: true, musicRole: 'TRAINER', musicInstrument: 'طنبور', musicLevel: 'first' },
  { num: 'M-028', fullName: 'محمد نور العصير', phone: '0998251078', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-shaheen', role: 'SECRETARY', scoutRank: 'كشاف فتى', jobTitle: 'أمين سر طليعة الشاهين', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-00012', fullName: 'محمد نور منصور', phone: '933972090', joinDate: '2025-01-01', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-qirsh', role: 'MEMBER', scoutRank: 'كشاف متقدم', jobTitle: 'عضو', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'ترومبيت', musicLevel: 'beginners' },
  { num: 'M-00006', fullName: 'مروان الصفوة', phone: '939853924', joinDate: '2021-01-01', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-anaconda', role: 'MEMBER', scoutRank: 'كشاف متقدم', jobTitle: 'عضو', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'ترومبيت', musicLevel: 'first' },
  { num: 'm-000016', fullName: 'مصعب السباعي', phone: '0980963283', joinDate: '2026-12-25', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', scoutRank: 'جوال', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-005', fullName: 'مصعب فهد', phone: '0994559863', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: null, role: 'MEMBER', scoutRank: '', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-000009', fullName: 'مضر اللوش', phone: '0954204188', joinDate: '2026-12-02', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: null, role: 'VICE_LEADER', scoutRank: 'جوال', jobTitle: 'نائب قائد فرقة المتقدم', inMusicTeam: true, musicRole: 'TRAINER', musicInstrument: 'ترومبيت', musicLevel: 'first' },
  // 72-83
  { num: 'm-000001', fullName: 'منذر كسيبي', phone: '0935897004', joinDate: '2026-12-01', stage: 'JAWALA', troopId: 'troop-jawala', patrolId: 'patrol-haitham', role: 'PATROL_LEADER', scoutRank: 'جوال', jobTitle: 'عريف رهط الهيثم', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-000008', fullName: 'منير ملا حسن', phone: '0993547491', joinDate: '2026-12-02', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: null, role: 'VICE_LEADER', scoutRank: 'جوال', jobTitle: 'نائب قائد فرقة المتقدم', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: 'ترومبيت', musicLevel: 'first' },
  { num: 'M-010', fullName: 'مهند شلار', phone: '0957552673', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-namir', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة النمر', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-027', fullName: 'ميار الجندي', phone: '0996848338', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: null, role: 'MEMBER', scoutRank: '', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-033', fullName: 'نزار الفقش', phone: '0939949', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-shaheen', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة الشاهين', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-00010', fullName: 'هادي فهد', phone: '993660168', joinDate: '2021-01-01', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: 'patrol-qirsh', role: 'PATROL_LEADER', scoutRank: 'كشاف متقدم', jobTitle: 'عريف طليعة القرش', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-000018', fullName: 'هاشم عبارة', phone: '0957551230', joinDate: '2026-12-25', stage: 'ASHBAL', troopId: 'troop-ashbal', patrolId: null, role: 'VICE_LEADER', scoutRank: 'جوال', jobTitle: 'نائب قائد فرقة الاشبال', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-011', fullName: 'هزاع سيد سليمان', phone: '0964896822', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: 'patrol-fahd', role: 'MEMBER', scoutRank: 'كشاف فتى', jobTitle: 'عضو طليعة الفهد', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-00017', fullName: 'يحيى الشعار', phone: '+971506320259', joinDate: '2025-09-09', stage: 'MUTAQADIM', troopId: 'troop-mutaqadim', patrolId: null, role: 'MEMBER', scoutRank: 'كشاف متقدم', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-004', fullName: 'يحيى علوان', phone: '0953859279', joinDate: '2026-11-28', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: null, role: 'MEMBER', scoutRank: '', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'M-001', fullName: 'يعرب طلاس', phone: '0932932436', joinDate: '2026-11-29', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: null, role: 'MEMBER', scoutRank: '', jobTitle: 'عضو', inMusicTeam: false, musicRole: null, musicInstrument: '', musicLevel: '' },
  { num: 'm-037', fullName: 'يوسف الراعي', phone: '', joinDate: '2009-11-29', stage: 'FITYAN', troopId: 'troop-fityan', patrolId: null, role: 'VICE_LEADER', scoutRank: 'جوال', jobTitle: 'نائب قائد ومحاسب فرقة', inMusicTeam: true, musicRole: 'MEMBER', musicInstrument: '', musicLevel: '' },
];

// Verify leader assignments onto the canonical troops
export const IMPORTED_TROOP_LEADERS: Record<
  string,
  { leaderId?: string; viceLeaderId?: string; assistantLeaderId?: string; trainerId?: string }
> = {
  'troop-ashbal': { leaderId: 'imp-m-000002', viceLeaderId: 'imp-m-000018' },
  'troop-fityan': { leaderId: 'imp-m-002', viceLeaderId: 'imp-m-038', assistantLeaderId: 'imp-M-036' },
  'troop-mutaqadim': { leaderId: 'imp-m-00008', viceLeaderId: 'imp-m-000007' },
  'troop-jawala': { leaderId: 'imp-m-000006', viceLeaderId: 'imp-m-000013' },
  'troop-music': { leaderId: 'imp-m-000006', trainerId: 'imp-m-000002' },
};

// Explicit additional troop/patrol memberships for members holding multiple roles simultaneously
// (e.g. Rovers who are members of فرقة الجوالة / رهط الهيثم while leading younger troops)
export const IMPORTED_EXTRA_MEMBERSHIPS: Record<string, MemberAssignment[]> = {
  'M-036': [
    { troopId: 'troop-jawala', patrolId: 'patrol-haitham', role: 'MEMBER', title: 'عضو رهط الهيثم' },
  ],
  'm-000002': [
    { troopId: 'troop-jawala', patrolId: 'patrol-haitham', role: 'MEMBER', title: 'عضو رهط الهيثم' },
  ],
  'm-002': [
    { troopId: 'troop-jawala', patrolId: 'patrol-haitham', role: 'MEMBER', title: 'عضو رهط الهيثم' },
  ],
  'm-000018': [
    { troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', title: 'جوال' },
  ],
  'm-038': [
    { troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', title: 'جوال' },
  ],
  'm-037': [
    { troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', title: 'جوال' },
  ],
  'm-00008': [
    { troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', title: 'جوال' },
  ],
  'm-000007': [
    { troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', title: 'جوال' },
  ],
  'm-000009': [
    { troopId: 'troop-jawala', patrolId: null, role: 'MEMBER', title: 'جوال' },
  ],
};

export function buildSeedMemberships(seed: ImportedMemberSeed): MemberAssignment[] {
  const list: MemberAssignment[] = [
    {
      troopId: seed.troopId,
      patrolId: seed.patrolId,
      role: seed.role,
      title: seed.jobTitle || undefined,
    },
  ];

  const extras = IMPORTED_EXTRA_MEMBERSHIPS[seed.num] || [];
  for (const extra of extras) {
    const exists = list.some(
      (a) => a.troopId === extra.troopId && a.patrolId === extra.patrolId && a.role === extra.role
    );
    if (!exists) list.push({ ...extra });
  }

  if (seed.inMusicTeam) {
    const exists = list.some((a) => a.troopId === 'troop-music');
    if (!exists) {
      list.push({
        troopId: 'troop-music',
        patrolId: null,
        role: seed.musicRole || 'MEMBER',
        title: seed.musicInstrument || 'عضو الفريق الموسيقي',
      });
    }
  }

  return list;
}
