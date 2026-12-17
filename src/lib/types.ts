import type { Node, Edge } from '@xyflow/react';

export type Category = 'entry' | 'message' | 'flow' | 'split' | 'data' | 'ai' | 'end';

export interface Rule {
  id: string;
  source: 'attribute' | 'event' | 'segment' | 'predictive' | 'engagement';
  field: string;
  op: string;
  value?: any;
  value2?: any;
  within?: number; // days, for event/date rules
  propFilters?: { prop: string; op: string; value: any }[];
}
export interface RuleGroup { id: string; combinator: 'and' | 'or'; rules: (Rule | RuleGroup)[] }
export const isGroup = (r: Rule | RuleGroup): r is RuleGroup => (r as RuleGroup).rules !== undefined;

export interface JData extends Record<string, unknown> {
  kind: string;
  label: string;
  config: Record<string, any>;
  notes?: string;
  disabled?: boolean;
}
export type JNode = Node<JData>;
export type JEdge = Edge<{ label?: string }>;

export interface Comment { id: string; nodeId?: string; author: string; text: string; at: number; resolved?: boolean; replies?: { author: string; text: string; at: number }[] }
export interface Version { id: string; number: number; note: string; at: number; author: string; status: 'published' | 'saved'; snapshot: { nodes: JNode[]; edges: JEdge[]; settings: JourneySettings } }

export interface JourneySettings {
  goal: { event: string; windowDays: number; exitOnGoal: boolean; secondary: string[]; attribution: string; revenueProp: string };
  exitCriteria: { events: string[]; segments: string[] };
  entry: { reentry: 'never' | 'after_exit' | 'after_days' | 'anytime'; reentryDays: number; maxEntriesPerUser: number; dailyCap: number; totalCap: number; exclusionSegments: string[]; requireConsent: boolean };
  delivery: { timezone: string; quietHours: boolean; quietStart: string; quietEnd: string; quietBehavior: 'delay' | 'skip'; frequencyCap: boolean; capCount: number; capDays: number; priority: 'high' | 'medium' | 'low'; rateLimit: number };
  schedule: { start: string; end: string; startMode: 'now' | 'scheduled' };
  audience: { controlGroupPct: number; globalHoldout: boolean; testSegment: string };
  compliance: { gdpr: boolean; suppressionSegment: string; transactionalBypass: boolean; dataRetentionDays: number };
  localization: { defaultLocale: string; locales: string[]; fallback: 'default' | 'skip' };
  approvals: { required: boolean; approvers: string[] };
  conversionCurrency: string;
}

export type JourneyStatus = 'draft' | 'in_review' | 'scheduled' | 'live' | 'paused' | 'stopped' | 'archived';

export interface Journey {
  id: string;
  name: string;
  description: string;
  status: JourneyStatus;
  tags: string[];
  folder: string;
  owner: string;
  createdAt: number;
  updatedAt: number;
  nodes: JNode[];
  edges: JEdge[];
  settings: JourneySettings;
  versions: Version[];
  comments: Comment[];
  liveVersion?: number;
  hasDraftChanges?: boolean;
  activity: { at: number; who: string; what: string }[];
  seed: number;
  approval?: { requestedBy: string; at: number; approver?: string; state: 'pending' | 'approved' | 'changes' };
}

export interface Issue { nodeId?: string; level: 'error' | 'warning'; msg: string; area?: string }

export interface Output { id: string; label: string; tone?: 'yes' | 'no' | 'neutral' | 'muted' }
