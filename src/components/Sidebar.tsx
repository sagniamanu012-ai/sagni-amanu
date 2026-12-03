import {
  BarChart3,
  Check,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Globe,
  KeyRound,
  LayoutDashboard,
  Lock,
  Settings,
  ShieldCheck,
  Target,
  UserCheck,
  X,
} from 'lucide-react';
import { FormEvent, useState } from 'react';
import {
  ActiveTab,
  SpecialistId,
  SpecialistProfile,
  UserRole,
} from '../types/crrsa';
import { CrrsaLogo } from './CrrsaLogo';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  fiscalYear: string;
  activeRole: UserRole;
  activeSpecialistId: SpecialistId;
  specialists: SpecialistProfile[];
  teamLeaderName: string;
  leaderPin?: string;
  onSwitchSession: (role: UserRole, specialistId?: SpecialistId) => void;
  onUpdateSpecialistPassword: (specialistId: SpecialistId, newPassword: string) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  fiscalYear,
  activeRole,
  activeSpecialistId,
  specialists,
  teamLeaderName,
  leaderPin,
  onSwitchSession,
  onUpdateSpecialistPassword,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [pinPromptOpen, setPinPromptOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  // Specialist password prompt state (when switching to a password-protected specialist)
  const [spPinPrompt, setSpPinPrompt] = useState<{
    targetId: SpecialistId;
    input: string;
    error: boolean;
  } | null>(null);

  // Self-service password change modal state (for active specialist)
  const [changePwdOpen, setChangePwdOpen] = useState(false);
  const [currentPwdInput, setCurrentPwdInput] = useState('');
  const [newPwdInput, setNewPwdInput] = useState('');
  const [confirmPwdInput, setConfirmPwdInput] = useState('');
  const [showModalPwds, setShowModalPwds] = useState(false);
  const [changePwdError, setChangePwdError] = useState<string | null>(null);
  const [pwdSuccessNotice, setPwdSuccessNotice] = useState<string | null>(null);

  const activeSpecialist =
    specialists.find((s) => s.id === activeSpecialistId) ?? specialists[0];

  const navItems: { id: ActiveTab; label: string; icon: typeof LayoutDashboard }[] =
    activeRole === 'team_leader'
      ? [
          { id: 'overview', label: 'አጠቃላይ እይታ', icon: LayoutDashboard },
          { id: 'annual-plan', label: 'ዓመታዊ ዕቅድ መስጫ', icon: Target },
          { id: 'plan-execution', label: 'እቅድና ክንውን', icon: BarChart3 },
          { id: 'register', label: 'ሳምንታዊ ስታንዳርድ እይታ', icon: ClipboardCheck },
          { id: 'cascading', label: 'የፈጻሚዎች ካስኪዲንግ', icon: FileSpreadsheet },
          { id: 'report', label: 'ሪፖርት', icon: FileText },
          { id: 'info-portal', label: 'መረጃ', icon: Globe },
          { id: 'settings', label: 'አስተዳዳሪ / ባለሙያዎች', icon: Settings },
        ]
      : [
          { id: 'overview', label: 'አጠቃላይ እይታ', icon: LayoutDashboard },
          { id: 'annual-plan', label: 'የተሰጠኝ ዓመታዊ ዕቅድ', icon: Target },
          { id: 'plan-execution', label: 'እቅድና ክንውን', icon: BarChart3 },
          { id: 'register', label: 'ስታንዳርድ ምዝገባ', icon: ClipboardCheck },
          { id: 'cascading', label: 'የእኔ ካስኪዲንግ', icon: FileSpreadsheet },
          { id: 'report', label: 'ሪፖርት', icon: FileText },
          { id: 'info-portal', label: 'መረጃ', icon: Globe },
        ];

  const handleSelectTeamLeader = () => {
    setSpPinPrompt(null);
    setChangePwdOpen(false);
    const cleanPin = (leaderPin ?? '').trim();
    if (cleanPin && activeRole !== 'team_leader') {
      setPinPromptOpen(true);
      setPinInput('');
      setPinError(false);
      return;
    }
    onSwitchSession('team_leader');
    setPinPromptOpen(false);
  };

  const handleVerifyPin = () => {
    const cleanPin = (leaderPin ?? '').trim();
    if (pinInput.trim() === cleanPin) {
      onSwitchSession('team_leader');
      setPinPromptOpen(false);
      setPinInput('');
      setPinError(false);
    } else {
      setPinError(true);
    }
  };

  const attemptSwitchToSpecialist = (targetId: SpecialistId) => {
    setPinPromptOpen(false);
    const targetSp = specialists.find((s) => s.id === targetId) ?? specialists[0];
    if (!targetSp) return;
    const requiredPwd = (targetSp.password ?? '').trim();
    if (requiredPwd) {
      setSpPinPrompt({
        targetId: targetSp.id,
        input: '',
        error: false,
      });
      return;
    }
    setSpPinPrompt(null);
    onSwitchSession('specialist', targetSp.id);
  };

  const handleVerifySpecialistPin = () => {
    if (!spPinPrompt) return;
    const targetSp = specialists.find((s) => s.id === spPinPrompt.targetId);
    if (!targetSp) {
      setSpPinPrompt(null);
      return;
    }
    const requiredPwd = (targetSp.password ?? '').trim();
    if (!requiredPwd || spPinPrompt.input.trim() === requiredPwd) {
      onSwitchSession('specialist', targetSp.id);
      setSpPinPrompt(null);
    } else {
      setSpPinPrompt((prev) => (prev ? { ...prev, error: true } : prev));
    }
  };

  const handleOpenChangePwdModal = () => {
    setCurrentPwdInput('');
    setNewPwdInput('');
    setConfirmPwdInput('');
    setShowModalPwds(false);
    setChangePwdError(null);
    setChangePwdOpen(true);
  };

  const handleSubmitSelfPasswordChange = (e: FormEvent) => {
    e.preventDefault();
    if (!activeSpecialist) return;
    const existingPwd = (activeSpecialist.password ?? '').trim();
    if (existingPwd && currentPwdInput.trim() !== existingPwd) {
      setChangePwdError('የአሁኑ ፓስወርድ ትክክል አይደለም።');
      return;
    }
    const cleanNew = newPwdInput.trim();
    if (!cleanNew) {
      setChangePwdError('እባክዎ አዲስ ፓስወርድ ያስገቡ።');
      return;
    }
    if (cleanNew !== confirmPwdInput.trim()) {
      setChangePwdError('አዲሱ ፓስወርድ እና ማረጋገጫው አይመሳሰሉም።');
      return;
    }

    onUpdateSpecialistPassword(activeSpecialist.id, cleanNew);
    setChangePwdOpen(false);
    setPwdSuccessNotice('ፓስወርድዎ በተሳካ ሁኔታ ተቀይሯል።');
    setTimeout(() => setPwdSuccessNotice(null), 4000);
  };

  const spPromptTarget = spPinPrompt
    ? specialists.find((s) => s.id === spPinPrompt.targetId)
    : undefined;
  const spPromptNeedsPwd = Boolean(spPromptTarget?.password?.trim());

  const navContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200">
      <div className="overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-3 min-w-0">
            <CrrsaLogo className="w-9 h-9 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#0E3A53] tracking-tight truncate">
                CRRSA ወረዳ 02
              </div>
              <div className="text-xs font-medium text-slate-600 truncate">
                የኩነት ቡድን
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            aria-label="ዝጋ"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Role & User Switcher (2 Users: Team Leader vs Specialist/Executor) */}
        <div className="p-3 border-b border-slate-200 space-y-2.5 bg-slate-50/60">
          <div className="text-[11px] font-semibold text-slate-500 px-1">
            የተገልጋይ ሚና ምርጫ
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={handleSelectTeamLeader}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                activeRole === 'team_leader'
                  ? 'bg-white text-[#0E3A53] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>ቡድን መሪ (Admin)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeRole === 'specialist') return;
                attemptSwitchToSpecialist(activeSpecialistId);
              }}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                activeRole === 'specialist'
                  ? 'bg-white text-[#0E3A53] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span>ፈጻሚ</span>
            </button>
          </div>

          {pinPromptOpen && (
            <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700">
                  <Lock className="w-3 h-3 text-[#0E3A53]" />
                  <span>የቡድን መሪ የይለፍ ቁጥር ያስገቡ</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPinPromptOpen(false)}
                  aria-label="ዝጋ"
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="password"
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    setPinError(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleVerifyPin();
                  }}
                  placeholder="PIN..."
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-mono focus:border-[#0E3A53] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleVerifyPin}
                  className="px-2.5 py-1 rounded bg-[#0E3A53] text-white text-xs font-medium whitespace-nowrap"
                >
                  ግባ
                </button>
              </div>
              {pinError && (
                <div className="text-[11px] text-red-600">የይለፍ ቁጥሩ ትክክል አይደለም።</div>
              )}
            </div>
          )}

          {spPinPrompt && (
            <div className="p-2.5 rounded-lg bg-white border border-[#0E3A53]/30 space-y-2 shadow-xs">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0E3A53]">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {activeRole === 'team_leader'
                      ? 'የፈጻሚ መግቢያ ፓስወርድ'
                      : `የ${spPromptTarget?.codeLabel ?? 'ባለሙያ'} ፓስወርድ`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSpPinPrompt(null)}
                  aria-label="ሰርዝ"
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {activeRole === 'team_leader' && (
                <select
                  aria-label="የፈጻሚ ምርጫ"
                  value={spPinPrompt.targetId}
                  onChange={(e) =>
                    setSpPinPrompt({
                      targetId: e.target.value as SpecialistId,
                      input: '',
                      error: false,
                    })
                  }
                  className="w-full rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800 focus:border-[#0E3A53] focus:outline-none"
                >
                  {specialists.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.codeLabel}
                      {s.fullName.trim() ? ` — ${s.fullName}` : ''}
                    </option>
                  ))}
                </select>
              )}

              {spPromptNeedsPwd ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="password"
                    autoFocus
                    value={spPinPrompt.input}
                    onChange={(e) =>
                      setSpPinPrompt((prev) =>
                        prev ? { ...prev, input: e.target.value, error: false } : prev
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleVerifySpecialistPin();
                    }}
                    placeholder="ፓስወርድ ያስገቡ..."
                    className="w-full rounded border border-slate-300 px-2 py-1 text-xs font-mono focus:border-[#0E3A53] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleVerifySpecialistPin}
                    className="px-2.5 py-1 rounded bg-[#0E3A53] text-white text-xs font-medium whitespace-nowrap"
                  >
                    ግባ
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">ፓስወርድ አልተቀመጠለትም</span>
                  <button
                    type="button"
                    onClick={handleVerifySpecialistPin}
                    className="px-2.5 py-1 rounded bg-[#0E3A53] text-white text-xs font-medium whitespace-nowrap"
                  >
                    ግባ
                  </button>
                </div>
              )}

              {spPinPrompt.error && (
                <div className="text-[11px] text-red-600">ፓስወርዱ ትክክል አይደለም።</div>
              )}
            </div>
          )}

          {activeRole === 'team_leader' ? (
            <div className="px-1.5 py-1 text-xs text-slate-600 space-y-0.5">
              <div className="font-semibold text-slate-900 truncate">
                {teamLeaderName.trim() ? teamLeaderName : 'የኩነት ቡድን መሪ'}
              </div>
              <div className="text-[11px] text-slate-500">
                የኩነት ቡድን መሪ · ወረዳ 02
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="space-y-1">
                <label
                  htmlFor="sidebar-specialist-select"
                  className="block text-[11px] text-slate-500 px-1"
                >
                  የፈጻሚ መለያ
                </label>
                <select
                  id="sidebar-specialist-select"
                  value={activeSpecialistId}
                  onChange={(e) => {
                    const nextId = e.target.value as SpecialistId;
                    if (nextId === activeSpecialistId) return;
                    attemptSwitchToSpecialist(nextId);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                >
                  {specialists.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.codeLabel}
                      {s.fullName.trim() ? ` — ${s.fullName}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 px-1">
                <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-500 truncate">
                  {activeSpecialist?.password?.trim() ? (
                    <>
                      <Lock className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span className="text-emerald-700 font-medium">ፓስወርድ አለው</span>
                    </>
                  ) : (
                    <span>ፓስወርድ የለውም</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={handleOpenChangePwdModal}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#0E3A53]/25 bg-white text-[#0E3A53] text-[11px] font-semibold hover:bg-[#0E3A53]/5 transition-colors whitespace-nowrap shrink-0"
                >
                  <KeyRound className="w-3 h-3" />
                  <span>ፓስወርድ ቀይር</span>
                </button>
              </div>

              {pwdSuccessNotice && (
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-medium text-emerald-800">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{pwdSuccessNotice}</span>
                </div>
              )}
            </div>
          )}
        </div>

        <nav className="p-3 space-y-1" aria-label="ዋና ማውጫ">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap text-left ${
                  isActive
                    ? 'bg-[#0E3A53] text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
        <div className="font-medium text-slate-700">ልደታ ክፍለ ከተማ · ወረዳ 02</div>
        <div>የኩነት ቡድን · {fiscalYear} በጀት ዓመት</div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:w-[268px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen no-print">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{navContent}</div>
        </div>
      )}

      {/* Specialist Self-Service Password Change Modal */}
      {changePwdOpen && activeSpecialist && (
        <div
          className="fixed inset-0 z-50 no-print flex items-center justify-center p-4 bg-slate-900/50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sp-self-pwd-modal-title"
        >
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-5 py-4 bg-[#0E3A53] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <KeyRound className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <h3
                    id="sp-self-pwd-modal-title"
                    className="text-sm font-bold truncate"
                  >
                    የባለሙያ ፓስወርድ መቀየሪያ
                  </h3>
                  <div className="text-[11px] text-sky-200 truncate">
                    {activeSpecialist.codeLabel}
                    {activeSpecialist.fullName.trim()
                      ? ` — ${activeSpecialist.fullName}`
                      : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChangePwdOpen(false)}
                aria-label="ዝጋ"
                className="p-1 rounded-md text-white/80 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitSelfPasswordChange} className="p-5 space-y-4">
              {Boolean(activeSpecialist.password?.trim()) && (
                <div>
                  <label
                    htmlFor="self-current-pwd"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    የአሁኑ ፓስወርድ
                  </label>
                  <input
                    id="self-current-pwd"
                    type={showModalPwds ? 'text' : 'password'}
                    autoFocus
                    value={currentPwdInput}
                    onChange={(e) => {
                      setCurrentPwdInput(e.target.value);
                      setChangePwdError(null);
                    }}
                    placeholder="የአሁኑን ፓስወርድ ያስገቡ..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="self-new-pwd"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  አዲስ ፓስወርድ
                </label>
                <input
                  id="self-new-pwd"
                  type={showModalPwds ? 'text' : 'password'}
                  autoFocus={!activeSpecialist.password?.trim()}
                  value={newPwdInput}
                  onChange={(e) => {
                    setNewPwdInput(e.target.value);
                    setChangePwdError(null);
                  }}
                  placeholder="አዲስ ፓስወርድ ያስገቡ..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="self-confirm-pwd"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  አዲሱን ፓስወርድ አረጋግጥ
                </label>
                <input
                  id="self-confirm-pwd"
                  type={showModalPwds ? 'text' : 'password'}
                  value={confirmPwdInput}
                  onChange={(e) => {
                    setConfirmPwdInput(e.target.value);
                    setChangePwdError(null);
                  }}
                  placeholder="አዲሱን ፓስወርድ በድጋሚ ያስገቡ..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono text-slate-900 focus:border-[#0E3A53] focus:outline-none"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showModalPwds}
                  onChange={(e) => setShowModalPwds(e.target.checked)}
                  className="rounded border-slate-300 text-[#0E3A53] focus:ring-[#0E3A53]"
                />
                <span className="inline-flex items-center gap-1">
                  {showModalPwds ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                  <span>ፓስወርዱን አሳይ</span>
                </span>
              </label>

              {changePwdError && (
                <div className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                  {changePwdError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setChangePwdOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  ሰርዝ
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0E3A53] text-white text-xs font-semibold hover:bg-[#09293b]"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>ፓስወርድ አፅድቅ</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
