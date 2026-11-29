import type { InteriorLayout } from '../../core/types';

interface BodyProfile {
  headingAlign: 'start' | 'center';
  quoteStyle: 'inset' | 'edge';
  runningHead: 'rule' | 'quiet';
  indent: number;
  paragraphGap: number;
  sectionBefore: number;
  sectionAfter: number;
  quoteInset: number;
  noteSize: number;
  noteRuleWidth: number;
}

function profile(
  headingAlign: BodyProfile['headingAlign'], quoteStyle: BodyProfile['quoteStyle'], runningHead: BodyProfile['runningHead'],
  indent: number, paragraphGap: number, sectionBefore: number, sectionAfter: number,
  quoteInset: number, noteSize: number, noteRuleWidth: number,
): BodyProfile {
  return { headingAlign, quoteStyle, runningHead, indent, paragraphGap, sectionBefore, sectionAfter, quoteInset, noteSize, noteRuleWidth };
}

/** 普通正文試排規格。段距與標題留白按正文行高，縮排按 em，注釋用比例。 */
export const BODY_PROFILES: Readonly<Partial<Record<string, BodyProfile>>> = {
  'psg-wenheng': profile('center', 'inset', 'rule', 2, 0.08, 1.2, 0.55, 1.75, 80, 28),
  'psg-yunzhang': profile('center', 'inset', 'quiet', 2, 0.05, 1.05, 0.45, 1.55, 78, 34),
  'psg-shuyuan': profile('start', 'edge', 'rule', 2, 0.1, 0.95, 0.45, 1.45, 77, 42),
  'psg-jinshi': profile('start', 'edge', 'quiet', 1.85, 0.04, 0.9, 0.35, 1.3, 77, 22),
  'psg-jingshi': profile('start', 'edge', 'rule', 1.5, 0.25, 1.2, 0.55, 1.35, 80, 32),
  'psg-gezhi': profile('start', 'inset', 'rule', 1.8, 0.15, 1.35, 0.6, 1.75, 79, 30),
  'psg-boya-research': profile('start', 'inset', 'quiet', 1.8, 0.18, 1.15, 0.55, 1.6, 81, 28),
  'psg-xueyuan': profile('start', 'inset', 'rule', 2, 0.13, 1.3, 0.6, 1.65, 80, 38),
  'psg-jingwei': profile('start', 'edge', 'rule', 0.9, 0.32, 1.15, 0.45, 1.2, 78, 25),
  'psg-lixing': profile('start', 'inset', 'quiet', 1, 0.4, 1.45, 0.55, 1.75, 77, 17),
  'psg-shuju': profile('start', 'edge', 'rule', 0.8, 0.28, 1, 0.4, 1.1, 76, 28),
  'psg-guancha': profile('start', 'edge', 'quiet', 1, 0.35, 1.1, 0.5, 1.3, 80, 30),
  'psg-lunzheng': profile('start', 'edge', 'rule', 1.2, 0.27, 1.3, 0.5, 1.45, 80, 30),
  'psg-celue': profile('start', 'edge', 'rule', 0.85, 0.38, 1.15, 0.6, 1.25, 79, 32),
  'psg-pinggu': profile('start', 'edge', 'rule', 0.8, 0.22, 0.9, 0.4, 1, 77, 38),
  'psg-moxing': profile('start', 'inset', 'quiet', 1.1, 0.23, 1.2, 0.5, 1.4, 79, 26),
  'psg-qingxu': profile('center', 'inset', 'quiet', 1.7, 0.32, 1.55, 0.72, 2.2, 78, 18),
  'psg-modian': profile('center', 'inset', 'quiet', 2, 0.21, 1.45, 0.6, 2.05, 80, 24),
  'psg-yaji': profile('center', 'inset', 'quiet', 1.8, 0.33, 1.38, 0.65, 2.15, 82, 20),
  'psg-cangshu': profile('start', 'edge', 'rule', 2, 0.09, 1.15, 0.4, 1.4, 80, 40),
  'psg-fengwu': profile('start', 'inset', 'quiet', 1.5, 0.28, 1.2, 0.6, 1.55, 81, 24),
  'psg-boya-humanities': profile('start', 'inset', 'quiet', 1.65, 0.36, 1.25, 0.66, 1.8, 81, 22),
  'psg-shiyi': profile('center', 'inset', 'quiet', 1.5, 0.44, 1.6, 0.65, 2.3, 82, 16),
  'psg-shilun': profile('start', 'edge', 'rule', 1.9, 0.2, 1.2, 0.5, 1.55, 79, 38),
  'psg-collegiate': profile('center', 'inset', 'quiet', 1.2, 0.12, 1.35, 0.48, 1.6, 80, 24),
  'psg-english-humanities': profile('start', 'inset', 'quiet', 1.1, 0.2, 1.32, 0.55, 1.85, 81, 25),
  'psg-english-theory': profile('start', 'edge', 'rule', 1.15, 0.15, 1.4, 0.5, 1.6, 80, 33),
  'psg-modern-academic': profile('start', 'edge', 'rule', 0.9, 0.34, 1.17, 0.45, 1.25, 79, 29),
  'psg-comparative': profile('start', 'edge', 'rule', 1, 0.26, 1.2, 0.47, 1.25, 79, 26),
  'psg-global-studies': profile('start', 'edge', 'quiet', 1.2, 0.3, 1.16, 0.52, 1.4, 80, 31),
  'psg-interdisciplinary': profile('start', 'edge', 'rule', 0.95, 0.33, 1.22, 0.53, 1.35, 81, 29),
  'psg-international': profile('start', 'inset', 'rule', 1.15, 0.2, 1.25, 0.5, 1.3, 79, 34),
  'psg-hexu': profile('center', 'inset', 'quiet', 1.1, 0.17, 1.3, 0.52, 1.75, 79, 23),
  'psg-dongya': profile('start', 'edge', 'rule', 1.3, 0.2, 1.18, 0.49, 1.55, 80, 31),
  'psg-fengya': profile('center', 'inset', 'quiet', 1.1, 0.41, 1.48, 0.62, 1.7, 78, 18),
  'psg-chosonhak': profile('start', 'inset', 'rule', 1.4, 0.22, 1.28, 0.55, 1.6, 81, 36),
  'psg-yanxiu': profile('start', 'edge', 'rule', 0.9, 0.36, 1.26, 0.6, 1.2, 84, 35),
  'psg-keji': profile('start', 'edge', 'rule', 0.9, 0.35, 1.15, 0.52, 1.1, 81, 24),
  'psg-shengtai': profile('start', 'inset', 'quiet', 1, 0.33, 1.23, 0.59, 1.35, 83, 27),
  'psg-zonghe': profile('start', 'edge', 'rule', 0.95, 0.43, 1.27, 0.57, 1.2, 82, 32),
  'psg-ink-landscape': profile('center', 'inset', 'quiet', 1.75, 0.39, 1.62, 0.75, 2.2, 82, 19),
  'psg-huizhou': profile('start', 'edge', 'rule', 1.7, 0.2, 1.33, 0.62, 1.55, 80, 37),
  'psg-dunhuang': profile('center', 'inset', 'rule', 1.8, 0.19, 1.48, 0.69, 1.8, 81, 39),
  'psg-maritime': profile('start', 'edge', 'rule', 1.25, 0.25, 1.2, 0.54, 1.3, 80, 31),
  'psg-cosmic': profile('start', 'edge', 'rule', 0.95, 0.29, 1.18, 0.51, 1.15, 80, 27),
  'psg-urban': profile('start', 'edge', 'rule', 1, 0.37, 1.15, 0.59, 1.25, 81, 30),
  'psg-creative-arts': profile('start', 'inset', 'quiet', 1.05, 0.48, 1.49, 0.65, 1.7, 82, 21),
  'psg-natural-sciences': profile('start', 'edge', 'rule', 1, 0.31, 1.21, 0.56, 1.3, 83, 36),
};

export const editorialBodyProfile = (layout: Pick<InteriorLayout, 'template' | 'masterRevision'>) =>
  layout.masterRevision === 2 ? BODY_PROFILES[layout.template] : undefined;
