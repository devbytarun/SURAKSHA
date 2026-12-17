import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth, DEMO_USERS } from '../context/AuthContext.tsx';
import { useI18n } from '../context/I18nContext.tsx';
import type { UserRole } from '../types/index.ts';
import {
  ArrowRight,
  ArrowLeft,
  GitCompare,
  Radio,
  ShieldCheck,
  Search,
  Users,
  Compass,
  Building2,
} from 'lucide-react';
import { LandingReconciliationVisual } from '../components/landing/LandingReconciliationVisual.tsx';
import { LandingSignalExtraction } from '../components/landing/LandingSignalExtraction.tsx';
import { LandingHumanVerification } from '../components/landing/LandingHumanVerification.tsx';
import { LiveActivityStrip } from '../components/ecosystem/LiveActivityStrip.tsx';

import heroValleyImg from '../assets/suraksha-hero.jpg';
import campOpsImg from '../assets/suraksha-camp.jpg';
import dispatchDeskImg from '../assets/suraksha-dispatch.jpg';

const ArrowActionButton: React.FC<{
  label: string;
  onClick: () => void;
  variant?: 'light' | 'on-olive';
}> = ({ label, onClick, variant = 'light' }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex items-center gap-2.5 pl-4 pr-1.5 py-1.5 rounded-[10px] text-xs font-medium transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] ${
      variant === 'on-olive'
        ? 'bg-white text-[#141814] hover:bg-[#f6f7f5]'
        : 'bg-white text-[#141814] border border-[#e4e6e2] hover:bg-[#f6f7f5] hover:border-[#c8ccc5]'
    }`}
  >
    <span>{label}</span>
    <span className="w-7 h-7 rounded-md bg-[#141814] text-white flex items-center justify-center shrink-0">
      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
    </span>
  </button>
);

export const LandingPage: React.FC = () => {
  const { profile, switchDemoRole } = useAuth();
  const { t, language } = useI18n();
  const navigate = useNavigate();

  const [activePlatformTab, setActivePlatformTab] = useState<'matching' | 'voice' | 'volunteer' | 'safeguards'>('matching');
  const [scaleSlideIndex, setScaleSlideIndex] = useState(0);

  const handleLaunchRole = async (role: UserRole, targetRoute: string) => {
    await switchDemoRole(role);
    navigate(targetRoute);
  };

  const scaleStages = [
    {
      num: '01',
      tag: language === 'hi' ? 'प्रविष्टि' : 'Intake',
      title: language === 'hi' ? 'सभी शिविरों से एकीकृत रिपोर्ट' : 'Unify Reports Into One Grid',
      desc:
        language === 'hi'
          ? 'परिवारों, बचाव दलों और अस्पतालों से प्राप्त रिपोर्टों को एक साझा प्रणाली में जोड़ें।'
          : 'Collect missing person filings, rescue shelter logs, and trauma triage into one shared directory.',
      image: campOpsImg,
    },
    {
      num: '02',
      tag: language === 'hi' ? 'सामान्यीकरण' : 'Structure',
      title: language === 'hi' ? 'स्पष्ट साक्ष्य संकेत' : 'Structure Field Chaos Clearly',
      desc:
        language === 'hi'
          ? 'हिन्दी और अंग्रेज़ी रेडियो संदेशों को आयु, वस्त्र और पहचान निशानों में बदलें।'
          : 'Convert noisy Hindi, Hinglish, and English radio logs into uniform searchable physical clues.',
      image: dispatchDeskImg,
    },
    {
      num: '03',
      tag: language === 'hi' ? 'सत्यापन' : 'Verify',
      title: language === 'hi' ? 'मानवीय समीक्षा और सुरक्षा' : 'Verify With Minor Safeguards',
      desc:
        language === 'hi'
          ? 'हर नाबालिग मामले में अभिभावक प्रमाण और अधिकारी की दोहरी स्वीकृति अनिवार्य है।'
          : 'Enforce Section 370 IPC guardian proof and dual-officer sign-off before any handover.',
      image: heroValleyImg,
    },
    {
      num: '04',
      tag: language === 'hi' ? 'ऑफ़लाइन सिंक' : 'Resilience',
      title: language === 'hi' ? 'नेटवर्क बंद होने पर भी कार्यशील' : 'Operate Through Blackouts',
      desc:
        language === 'hi'
          ? 'इंटरनेट न होने पर स्थानीय कतार में सुरक्षित सहेजें और नेटवर्क लौटते ही सिंक करें।'
          : 'Queue shelter intakes locally during cellular blackouts and synchronize automatically on reconnect.',
      image: campOpsImg,
    },
  ];

  const visibleSlides = [
    scaleStages[scaleSlideIndex % scaleStages.length],
    scaleStages[(scaleSlideIndex + 1) % scaleStages.length],
  ];

  const platformDetails = {
    matching: {
      title: language === 'hi' ? 'साक्ष्य मिलान प्रणाली' : 'Deterministic Matching',
      desc:
        language === 'hi'
          ? 'अधूरे नाम या अज्ञात जीवित व्यक्तियों के बीच भी शारीरिक निशानों, कपड़ों और स्थान के आधार पर सटीक मिलान।'
          : 'Scores 9 physical and location attributes across missing and rescued reports without penalizing missing data.',
      actionLabel: language === 'hi' ? 'केस डायरेक्टरी देखें' : 'Open Case Directory',
      onAction: () => navigate('/cases'),
    },
    voice: {
      title: language === 'hi' ? 'वॉइस और रेडियो इनटेक' : 'Voice & Radio Intake',
      desc:
        language === 'hi'
          ? 'आपातकालीन रेडियो ट्रांसक्रिप्ट से तुरंत आयु, लिंग, चोट और शिविर स्थान निकालें।'
          : 'Extract structured survivor attributes directly from field voice dictation or VHF radio dispatch notes.',
      actionLabel: language === 'hi' ? 'वॉइस इनटेक खोलें' : 'Open Voice Intake',
      onAction: () => handleLaunchRole('NGO', '/report/voice'),
    },
    volunteer: {
      title: language === 'hi' ? 'स्वयंसेवक और आपदा राहत नेटवर्क' : 'Volunteer & Relief Grid',
      desc:
        language === 'hi'
          ? 'फील्ड और शहर-आधारित स्वयंसेवकों को सत्यापित कौशल के आधार पर राहत शिविरों और परिवार सहायता से जोड़ें।'
          : 'Coordinate field relief teams and remote city desks using eligibility-first skill screening and verified service records.',
      actionLabel: language === 'hi' ? 'स्वयंसेवक केंद्र खोलें' : 'Open Volunteer Hub',
      onAction: () => navigate('/volunteer'),
    },
    safeguards: {
      title: language === 'hi' ? 'बाल सुरक्षा और RBAC' : 'RBAC & Child Protection',
      desc:
        language === 'hi'
          ? 'परिवारों के लिए गोपनीय सुरक्षा और नाबालिगों की सुपुर्दगी से पहले कठोर प्रमाण जांच।'
          : 'Isolates sensitive trauma notes per role and blocks minor handovers without verified guardian documents.',
      actionLabel: language === 'hi' ? 'समीक्षा कतार खोलें' : 'Open Review Queue',
      onAction: () => handleLaunchRole('REVIEWER', '/review'),
    },
  };

  const activePlatform = platformDetails[activePlatformTab];

  return (
    <div className="bg-white text-[#3f453f] font-body">
      {/* 1. HERO FRAME (Matches reference full-bleed rounded landscape frame) */}
      <section className="container-suraksha pt-4 sm:pt-6 pb-12 sm:pb-16">
        <div className="relative rounded-[24px] overflow-hidden min-h-[540px] sm:min-h-[600px] flex flex-col justify-between bg-[#2d3f18]">
          <img
            src={heroValleyImg}
            alt="Mist-covered Himalayan river valley with an organized emergency relief camp on a green ridge"
            width={1400}
            height={788}
            fetchPriority="high"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-gradient-to-b from-[#141814]/45 via-[#141814]/35 to-[#141814]/75"
            aria-hidden="true"
          />

          {/* Top Bar inside Hero Frame */}
          <div className="relative z-10 px-5 sm:px-8 pt-5 sm:pt-6 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center px-3 py-1 rounded-xl sm:rounded-full bg-white/90 text-[#141814] text-xs font-medium text-center">
              {t('hero_network_tag')}
            </span>
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#141814]/65 text-white/95 text-xs font-medium backdrop-blur-sm">
              SURAKSHA · {t('hero_simulated_tag')}
            </span>
          </div>

          {/* Center Display Headline */}
          <div className="relative z-10 px-5 sm:px-10 py-10 text-center max-w-4xl mx-auto">
            <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-medium text-white tracking-[-0.025em] leading-[1.08]">
              {t('hero_title')}
            </h1>
          </div>

          {/* Bottom Supporting Statement & Primary Actions */}
          <div className="relative z-10 px-5 sm:px-10 pb-7 sm:pb-9 flex flex-col items-center text-center gap-5">
            <p className="text-sm sm:text-base text-white/90 max-w-2xl leading-relaxed">
              {t('hero_subtitle')}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => handleLaunchRole('VOLUNTEER', '/report/missing')}
                className="inline-flex items-center gap-2.5 pl-4 pr-1.5 py-1.5 rounded-[10px] bg-white text-[#141814] hover:bg-[#f6f7f5] text-xs sm:text-sm font-medium transition-[background-color,transform] duration-150 active:scale-[0.97]"
              >
                <span>{t('hero_cta_missing')}</span>
                <span className="w-7 h-7 rounded-md bg-[#141814] text-white flex items-center justify-center">
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleLaunchRole('NGO', '/report/found')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#2d3f18]/90 text-white hover:bg-[#2d3f18] border border-white/25 text-xs sm:text-sm font-medium transition-[background-color,transform] duration-150 active:scale-[0.97]"
              >
                <span>{t('hero_cta_found')}</span>
              </button>

              <Link
                to="/disasters"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-[#141814]/55 text-white hover:bg-[#141814]/75 border border-white/20 text-xs sm:text-sm font-medium transition-colors"
              >
                <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{language === 'hi' ? 'सक्रिय आपदाएं और स्वयंसेवक' : 'Disasters & Volunteers'}</span>
              </Link>

              <Link
                to="/cases"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[10px] bg-[#141814]/55 text-white hover:bg-[#141814]/75 border border-white/20 text-xs sm:text-sm font-medium transition-colors"
              >
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('hero_cta_search')}</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Live Telemetry Activity Strip immediately below Hero Frame */}
        <div className="mt-5">
          <LiveActivityStrip highlightMode="DISASTERS" />
        </div>
      </section>

      {/* 2. BUILT FOR DISASTER COORDINATION (Matches Reference Split + 3 Stacked Cards) */}
      <section className="container-suraksha py-12 sm:py-20 border-t border-[#e4e6e2]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left Narrative Column */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <h2 className="text-3xl sm:text-4xl font-medium tracking-[-0.02em] leading-[1.15] text-[#141814]">
                {language === 'hi'
                  ? 'विश्वसनीय आपदा समन्वय के लिए निर्मित'
                  : 'Built for Calm Crisis Coordination'}
              </h2>
            </div>

            <div className="space-y-6">
              <p className="text-sm sm:text-base text-[#646a63] leading-relaxed max-w-md">
                {t('problem_desc')}
              </p>

              <div className="grid grid-cols-2 gap-3 max-w-xs">
                <img
                  src={campOpsImg}
                  alt="Solar-powered disaster relief shelter camp in valley terrain"
                  width={320}
                  height={240}
                  loading="lazy"
                  className="w-full aspect-[4/3] object-cover rounded-xl border border-[#e4e6e2]"
                />
                <img
                  src={dispatchDeskImg}
                  alt="Field dispatcher tablet and VHF radio beside hillside window"
                  width={320}
                  height={240}
                  loading="lazy"
                  className="w-full aspect-[4/3] object-cover rounded-xl border border-[#e4e6e2]"
                />
              </div>
            </div>
          </div>

          {/* Right 3 Stacked Feature Cards (Middle Olive Card) */}
          <div className="lg:col-span-7 space-y-4">
            {/* Card 1: Light */}
            <div className="rounded-2xl border border-[#e4e6e2] bg-[#f6f7f5] p-5 sm:p-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-5">
              <div className="space-y-3 flex-1 min-w-0">
                <div className="space-y-1.5">
                  <h3 className="text-lg sm:text-xl font-medium text-[#141814]">
                    {t('problem_suraksha_core')}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#646a63] leading-relaxed">
                    {t('problem_suraksha_desc')}
                  </p>
                </div>
                <ArrowActionButton
                  label={language === 'hi' ? 'डायरेक्टरी खोलें' : 'Explore Registry'}
                  onClick={() => navigate('/cases')}
                />
              </div>
              <img
                src={heroValleyImg}
                alt="Himalayan watershed relief sector"
                width={200}
                height={150}
                loading="lazy"
                className="w-full sm:w-40 h-32 object-cover rounded-xl shrink-0"
              />
            </div>

            {/* Card 2: Deep Olive Green (#2d3f18) */}
            <div className="rounded-2xl bg-[#2d3f18] text-white p-5 sm:p-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-5">
              <div className="space-y-3 flex-1 min-w-0">
                <div className="space-y-1.5">
                  <h3 className="text-lg sm:text-xl font-medium text-white">
                    {language === 'hi' ? 'ऑफ़लाइन कतार और बाल सुरक्षा' : 'Offline Blackout Sync & Safeguards'}
                  </h3>
                  <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                    {t('safeguards_desc')}
                  </p>
                </div>
                <ArrowActionButton
                  label={language === 'hi' ? 'समीक्षा कतार देखें' : 'Review Safeguards'}
                  variant="on-olive"
                  onClick={() => handleLaunchRole('REVIEWER', '/review')}
                />
              </div>
              <img
                src={campOpsImg}
                alt="Organized relief camp and communication mast"
                width={200}
                height={150}
                loading="lazy"
                className="w-full sm:w-40 h-32 object-cover rounded-xl shrink-0"
              />
            </div>

            {/* Card 3: Light */}
            <div className="rounded-2xl border border-[#e4e6e2] bg-[#f6f7f5] p-5 sm:p-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-5">
              <div className="space-y-3 flex-1 min-w-0">
                <div className="space-y-1.5">
                  <h3 className="text-lg sm:text-xl font-medium text-[#141814]">
                    {language === 'hi' ? 'हिन्दी, अंग्रेज़ी और वॉइस इनटेक' : 'Hindi, English & Voice Intake'}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#646a63] leading-relaxed">
                    {t('trans_desc')}
                  </p>
                </div>
                <ArrowActionButton
                  label={language === 'hi' ? 'वॉइस पार्सर खोलें' : 'Open Voice Intake'}
                  onClick={() => handleLaunchRole('NGO', '/report/voice')}
                />
              </div>
              <img
                src={dispatchDeskImg}
                alt="Field tablet and radio dispatch console"
                width={200}
                height={150}
                loading="lazy"
                className="w-full sm:w-40 h-32 object-cover rounded-xl shrink-0"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3. PLATFORM AS ONE SYSTEM (Matches Reference Asymmetric Visual + Interactive Tabs) */}
      <section id="platform" className="bg-[#f6f7f5] border-y border-[#e4e6e2] py-14 sm:py-20">
        <div className="container-suraksha">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Left Portrait Image */}
            <div className="lg:col-span-5">
              <img
                src={dispatchDeskImg}
                alt="Suraksha field coordination desk with rugged tablet and two-way radio"
                width={640}
                height={800}
                loading="lazy"
                className="w-full aspect-[4/5] object-cover rounded-2xl border border-[#e4e6e2]"
              />
            </div>

            {/* Right Interactive System Explorer */}
            <div className="lg:col-span-7 space-y-6">
              <div className="space-y-3">
                <span className="text-xs font-medium text-[#646a63]">
                  {language === 'hi' ? 'एकीकृत प्रणाली' : 'The Platform'}
                </span>
                <h2 className="text-3xl sm:text-4xl font-medium tracking-[-0.02em] leading-[1.15] text-[#141814]">
                  {language === 'hi'
                    ? 'आपदा प्रतिक्रिया को एक प्रणाली के रूप में संचालित करें'
                    : 'Manage Disaster Response as One System'}
                </h2>

                {/* 4 Icon Selector Tabs */}
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  {[
                    { id: 'matching' as const, label: 'Matching', icon: GitCompare },
                    { id: 'voice' as const, label: 'Voice Intake', icon: Radio },
                    { id: 'volunteer' as const, label: 'Volunteer Grid', icon: Users },
                    { id: 'safeguards' as const, label: 'Safeguards', icon: ShieldCheck },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activePlatformTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActivePlatformTab(tab.id)}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors duration-150 ${
                          active
                            ? 'bg-[#141814] text-white'
                            : 'bg-white text-[#3f453f] border border-[#e4e6e2] hover:bg-[#eceeed]'
                        }`}
                        aria-pressed={active}
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-5 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-md">
                    <h3 className="text-lg font-medium text-[#141814]">{activePlatform.title}</h3>
                    <p className="text-xs sm:text-sm text-[#646a63] leading-relaxed">
                      {activePlatform.desc}
                    </p>
                  </div>
                  <div className="shrink-0">
                    <ArrowActionButton label={activePlatform.actionLabel} onClick={activePlatform.onAction} />
                  </div>
                </div>

                {activePlatformTab === 'matching' && <LandingReconciliationVisual />}
                {activePlatformTab === 'voice' && <LandingSignalExtraction />}
                {activePlatformTab === 'volunteer' && (
                  <div className="rounded-2xl bg-white text-[#141814] border border-[#e4e6e2] overflow-hidden font-body">
                    <div className="border-b border-[#e4e6e2] bg-[#f6f7f5] px-5 py-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-medium text-[#141814]">
                        <Users className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
                        <span>Unified Field & City-Based Volunteer Network</span>
                      </div>
                      <span className="text-[11px] font-medium text-[#2d3f18] bg-[#eef3e8] px-2.5 py-0.5 rounded-full border border-[#c9d7ba]">
                        Eligibility-First
                      </span>
                    </div>
                    <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-4 rounded-xl bg-[#f6f7f5] border border-[#e4e6e2] space-y-1.5">
                        <strong className="text-[#141814] block">Field Disaster Deployment</strong>
                        <p className="text-[#646a63] leading-relaxed">
                          Verified NGO and independent responders assist with shelter food kits, triage support, and found-person intake.
                        </p>
                      </div>
                      <div className="p-4 rounded-xl bg-[#eef3e8] border border-[#c9d7ba] space-y-1.5">
                        <strong className="text-[#2d3f18] block">Remote City Assistance Desks</strong>
                        <p className="text-[#3f453f] leading-relaxed">
                          Volunteers in distant cities like Jaipur help separated families file bilingual missing-person reports and supply leads.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
                {activePlatformTab === 'safeguards' && <LandingHumanVerification />}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. DESIGNED TO WORK AT SCALE (Matches Reference 01/04 Stepper + 2-up Cards + Bottom Banner) */}
      <section id="how-it-works" className="container-suraksha py-14 sm:py-20 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <span className="text-xs font-medium text-[#646a63]">
              {language === 'hi' ? 'कार्यप्रणाली' : 'How It Works'}
            </span>
            <h2 className="text-3xl sm:text-4xl font-medium tracking-[-0.02em] leading-[1.15] text-[#141814]">
              {t('pipeline_title')}
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[#646a63] max-w-sm leading-relaxed">
            {t('pipeline_desc')}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 01/04 Counter + Prev/Next Buttons */}
          <div className="lg:col-span-3 flex flex-col justify-between gap-6">
            <div className="space-y-2">
              <div className="text-4xl font-medium text-[#141814] tabular-nums tracking-tight">
                {scaleStages[scaleSlideIndex].num}
                <span className="text-lg text-[#8d938b]">/04</span>
              </div>
              <p className="text-xs sm:text-sm text-[#646a63] leading-relaxed">
                {scaleStages[scaleSlideIndex].desc}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setScaleSlideIndex((i) => (i - 1 + scaleStages.length) % scaleStages.length)}
                className="w-9 h-9 rounded-lg border border-[#e4e6e2] bg-white text-[#141814] hover:bg-[#f6f7f5] flex items-center justify-center transition-colors active:scale-[0.97]"
                aria-label="Previous workflow stage"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setScaleSlideIndex((i) => (i + 1) % scaleStages.length)}
                className="w-9 h-9 rounded-lg bg-[#141814] text-white hover:bg-[#252b25] flex items-center justify-center transition-colors active:scale-[0.97]"
                aria-label="Next workflow stage"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Right 2-up Stage Cards */}
          <div className="lg:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {visibleSlides.map((slide) => (
              <div
                key={slide.num}
                className="relative rounded-2xl overflow-hidden min-h-[260px] flex flex-col justify-between p-5 bg-[#2d3f18]"
              >
                <img
                  src={slide.image}
                  alt={slide.title}
                  width={560}
                  height={360}
                  loading="lazy"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#141814]/85 via-[#141814]/35 to-[#141814]/15"
                  aria-hidden="true"
                />
                <span className="relative z-10 self-start px-3 py-1 rounded-full bg-white/85 text-[#141814] text-xs font-medium">
                  {slide.tag}
                </span>
                <div className="relative z-10 space-y-1.5">
                  <h3 className="text-lg font-medium text-white">{slide.title}</h3>
                  <p className="text-xs text-white/85 leading-relaxed">{slide.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Wide Field Panorama Banner */}
        <div className="relative rounded-2xl overflow-hidden min-h-[240px] sm:h-72 border border-[#e4e6e2]">
          <img
            src={campOpsImg}
            alt="Field shelter operations and solar communication relay"
            width={1280}
            height={420}
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#141814]/90 via-[#141814]/40 to-transparent"
            aria-hidden="true"
          />
          <div className="relative z-10 h-full min-h-[240px] sm:min-h-0 p-4 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex items-center gap-2 mt-auto sm:mt-0">
              <img
                src={heroValleyImg}
                alt="Watershed valley"
                width={56}
                height={56}
                loading="lazy"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover border-2 border-white/80"
              />
              <img
                src={dispatchDeskImg}
                alt="Field desk"
                width={56}
                height={56}
                loading="lazy"
                className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl object-cover border-2 border-white/80"
              />
            </div>
            <div className="text-white sm:text-right">
              <div className="text-xs text-white/80">India Disaster Grid · Simulation Mode</div>
              <div className="text-sm sm:text-base font-medium">
                NGO, Volunteer, Hospital & Coordinator Desks Connected
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. ECOSYSTEM ENTRY HUBS */}
      <section className="container-suraksha py-12 sm:py-16 border-t border-[#e4e6e2]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div className="space-y-1 max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#141814]">
              {language === 'hi' ? 'संपूर्ण आपदा प्रतिक्रिया नेटवर्क' : 'One Connected Response Ecosystem'}
            </h2>
            <p className="text-xs sm:text-sm text-[#646a63]">
              Direct operational hubs for field & city volunteers, relief NGOs, hospitals, disaster coordinators, and CSR impact auditing.
            </p>
          </div>
          <Link to="/disasters" className="text-xs font-semibold text-[#2d3f18] hover:underline shrink-0">
            View Active Disasters
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              title: 'Disasters & Relief Needs',
              desc: 'Browse active flood corridors, relief camps, and open supply or volunteer tasks.',
              to: '/disasters',
              cta: 'Open Disasters Hub',
              icon: Compass,
            },
            {
              title: 'Volunteer Network',
              desc: 'Join field relief teams or remote city family assistance desks with verified skills.',
              to: '/volunteer',
              cta: 'Open Volunteer Hub',
              icon: Users,
            },
            {
              title: 'NGO & Hospital Ops',
              desc: 'Manage relief requirements, eligibility-first shortlists, and survivor triage.',
              to: '/ngo',
              cta: 'Open NGO Console',
              icon: Building2,
            },
            {
              title: 'Command & CSR Ledger',
              desc: 'Coordinate disaster operations and inspect redacted verified impact records.',
              to: '/command',
              cta: 'Open Command Center',
              icon: ShieldCheck,
            },
          ].map((hub) => {
            const Icon = hub.icon;
            return (
              <Link
                key={hub.to}
                to={hub.to}
                className="p-5 rounded-2xl bg-[#f6f7f5] border border-[#e4e6e2] hover:border-[#2d3f18] transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-[#141814]">
                    <Icon className="w-4 h-4 text-[#2d3f18]" aria-hidden="true" />
                    <span>{hub.title}</span>
                  </div>
                  <p className="text-xs text-[#646a63] leading-relaxed">{hub.desc}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2d3f18]">
                  {hub.cta} <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 6. FRONTLINE ROLE LAUNCHER (RBAC Simulation Switcher) */}
      <section className="bg-[#f6f5f0] border-t border-[#dadcd2] py-12 sm:py-16">
        <div className="container-suraksha space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1">
              <h2 className="type-section text-[#141812]">{t('personas_title')}</h2>
              <p className="text-[14px] text-[#586056]">{t('personas_desc')}</p>
            </div>
            <Link
              to="/cases"
              className="text-[13px] font-semibold text-[#1d3310] hover:underline shrink-0"
            >
              {t('closing_cta_directory')}
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {(Object.keys(DEMO_USERS) as UserRole[]).map((r) => {
              const user = DEMO_USERS[r];
              const isCurrent = profile?.role === r;
              const dest =
                r === 'VOLUNTEER'
                  ? '/volunteer'
                  : r === 'NGO'
                  ? '/ngo'
                  : r === 'CSR'
                  ? '/csr'
                  : r === 'ADMIN'
                  ? '/command'
                  : '/dashboard';
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => handleLaunchRole(r, dest)}
                  className={`p-4 rounded-xl border text-left transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] ${
                    isCurrent
                      ? 'bg-[#1d3310] text-white border-[#1d3310] shadow-card'
                      : 'bg-white border-[#dadcd2] text-[#141812] hover:border-[#1d3310] hover:bg-[#ebf1e3]/50 shadow-card'
                  }`}
                >
                  <div className={`text-[12px] font-semibold ${isCurrent ? 'text-white/85' : 'text-[#1d3310]'}`}>
                    {r.replace('_', ' ')}
                  </div>
                  <div className="text-[15px] font-semibold truncate mt-1">{user.fullName}</div>
                  <div className={`text-[12px] truncate mt-0.5 ${isCurrent ? 'text-white/80' : 'text-[#586056]'}`}>
                    {user.orgName}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
