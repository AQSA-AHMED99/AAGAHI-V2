export type LanguageMode = 'en' | 'ur' | 'roman';

export type UserRole = 'citizen' | 'lawyer' | 'admin';

export type AppOperatingMode = 'demo' | 'functional';

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  preferredLanguage: LanguageMode;
  province: string;
  city: string;
  isDemo: boolean;
  createdAt: string;
}

export type LawyerVerificationStatus =
  | 'incomplete'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'expired';

export interface LawyerProfile {
  id: string;
  userId: string;
  fullName: string;
  barCouncilNo: string;
  province: string;
  city: string;
  practiceAreas: string[];
  languages: string[];
  consultationMode: string;
  experienceYears: number | null;
  verificationStatus: LawyerVerificationStatus;
  verificationEvidence?: string;
  bio: string;
  verifiedAt: string | null;
  isDemo: boolean;
}

export type CaseStatus =
  | 'New'
  | 'Information Needed'
  | 'Under Review'
  | 'Action Required'
  | 'Waiting for External Response'
  | 'In Progress'
  | 'Resolved'
  | 'Closed';

export interface LegalCase {
  id: string;
  userId: string;
  title: string;
  category: string;
  description: string;
  jurisdiction: string;
  location: string;
  parties: string[];
  status: CaseStatus;
  aiSummary: string;
  userConfirmedSummary: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CaseEvent {
  id: string;
  caseId: string;
  eventType: string;
  title: string;
  details: string;
  eventDate: string;
  document_id?: string | null;
  document_name?: string | null;
  evidence_ref?: string;
  createdAt: string;
}

export interface CaseTask {
  id: string;
  caseId: string | null;
  userId: string;
  title: string;
  dueDate: string | null;
  priority: 'high' | 'medium' | 'low';
  status: 'pending' | 'completed';
  sourceType: string;
  createdAt: string;
}

export type FieldConfidence =
  | 'high'
  | 'needs_confirmation'
  | 'not_detected'
  | 'unreadable';

export interface ExtractedField {
  id: string;
  documentId: string;
  fieldKey: string;
  fieldLabel: string;
  rawValue: string;
  confirmedValue: string;
  confidence: FieldConfidence;
  isUserConfirmed: boolean;
  pageNumber: number;
}

export interface DocumentExplanation {
  whatIsThis: string;
  whyReceived: string;
  whatItMeans: string;
  responsibilities: string[];
  importantDatesNote: string;
  nextSteps: string[];
  legalTerms: Array<{ term: string; simpleMeaning: string }>;
  potentialRisks: string[];
  missingOrUnclear: string[];
  sourceTextVsAiNote: string;
}

export interface DocumentAnalysisResult {
  aiPending?: boolean;
  aiError?: string;
  documentOverview: string;
  whyReceived: string;
  responsibilities: string[];
  potentialRisks: string[];
  missingOrUnclear: string[];
  recommendedNextSteps: string[];
  detectedDates: Array<{
    date: string;
    description: string;
    dateType: string;
    confidence: FieldConfidence;
    sourcePage: number;
  }>;
  relevantTopics: string[];
  identifiers?: Array<{ label: string; value: string; confidence: string }>;
  clauses?: Array<{ title: string; summary: string }>;
  suggestedTasks?: Array<{ title: string; priority: string; dueDateHint?: string }>;
  matchedSources?: Array<{
    sourceId: string;
    title: string;
    sectionOrArticle: string;
    officialUrl: string;
    jurisdiction: string;
    reviewStatus: string;
  }>;
  explanations: {
    en: DocumentExplanation;
    ur: DocumentExplanation;
    roman: DocumentExplanation;
  };
}

export interface UploadedDocument {
  id: string;
  userId: string;
  caseId: string | null;
  folder: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256?: string;
  integrityEvents?: Array<{
    event_type: string;
    recorded_sha256: string;
    observed_sha256: string;
    result: string;
    created_at: string;
  }>;
  docType: string;
  languageDetected: string;
  rawExtractedText: string;
  ocrConfidence: 'high' | 'medium' | 'low';
  analysis: DocumentAnalysisResult | null;
  fields?: ExtractedField[];
  isDemo: boolean;
  createdAt: string;
}

export interface DraftItem {
  id: string;
  userId: string;
  caseId: string | null;
  title: string;
  draftType: string;
  language: LanguageMode;
  content: string;
  uncertainHighlights: string[];
  reviewChecklist: string[];
  status: 'draft' | 'ready_for_review' | 'lawyer_reviewed';
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DraftVersion {
  id: string;
  draftId: string;
  versionNum: number;
  content: string;
  createdAt: string;
}

export type ReminderStatus =
  | 'upcoming'
  | 'due_soon'
  | 'overdue'
  | 'completed'
  | 'cancelled';

export interface ReminderItem {
  id: string;
  userId: string;
  caseId: string | null;
  documentId: string | null;
  title: string;
  dueDate: string;
  dateType:
    | 'Document date'
    | 'Hearing date'
    | 'Application deadline'
    | 'Response period'
    | 'Appointment'
    | 'Payment date'
    | 'User-created reminder'
    | 'Other';
  sourceLabel: string;
  sourcePage: number | null;
  confidence: FieldConfidence;
  userConfirmed: boolean;
  legallyVerified: boolean;
  status: ReminderStatus;
  isDemo: boolean;
  createdAt: string;
}

export interface CitationValidation {
  groundedCount: number;
  removedUngroundedCount?: number;
  removedCount?: number;
  retrievalStrongMatch?: boolean;
  allGrounded?: boolean;
  abstained?: boolean;
  topScore?: number;
  attachedDocumentUsed?: string | null;
}

export interface StructuredAssistantResponse {
  category: string;
  urgencyLevel: 'normal' | 'elevated' | 'urgent';
  urgencyReason?: string;
  whatIUnderstood: string;
  whatItMayMean: string;
  whatIsStillUnclear: string[];
  clarifyingQuestion?: string;
  relevantInformation: Array<{
    point: string;
    sourceId?: string;
    sourceTitle: string;
    sourceUrl?: string;
    jurisdiction: string;
    verificationStatus: string;
  }>;
  recommendedNextSteps: string[];
  documentsToPrepare: string[];
  whenToSeekProfessionalHelp: string;
  suggestedModule?: string;
  citationValidation?: CitationValidation;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  structured: StructuredAssistantResponse | null;
  createdAt: string;
}

export interface Conversation {
  id: string;
  userId: string;
  caseId: string | null;
  title: string;
  language: LanguageMode;
  category: string;
  jurisdiction: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SourceReviewStatus =
  | 'official'
  | 'secondary'
  | 'under_review'
  | 'superseded'
  | 'not_verified'
  | 'unavailable'
  | 'archived';

export interface LegalSource {
  id: string;
  title: string;
  issuingAuthority: string;
  officialUrl: string;
  jurisdiction: string;
  province?: string;
  sourceType: string;
  topic: string;
  category?: string;
  publicationDate: string;
  effectiveDate: string;
  amendmentStatus: string;
  lastCheckedDate: string;
  reviewStatus: SourceReviewStatus;
  summary: string;
  keyProvisions: string;
  sourceProvenance?: string;
  version: string;
  active: boolean;
}

export interface LegalChunkHit {
  id: string;
  sourceId: string;
  sourceTitle: string;
  issuingAuthority: string;
  officialUrl: string;
  jurisdiction: string;
  province: string;
  category: string;
  topic: string;
  reviewStatus: string;
  amendmentStatus: string;
  lastCheckedDate: string;
  sectionRef: string;
  articleRef: string;
  heading: string;
  content: string;
  pageRef: string;
  score: number;
  matchReasons: string[];
}

export interface SavedResearchItem {
  id: string;
  userId?: string;
  caseId: string | null;
  caseTitle?: string | null;
  question: string;
  jurisdiction: string;
  answer: Record<string, unknown>;
  citations: Array<Record<string, string>>;
  createdAt: string;
}

export interface GovernmentService {
  id: string;
  title: string;
  titleUr: string;
  category: string;
  jurisdiction: string;
  district: string;
  authority: string;
  officialUrl: string;
  contactInfo?: string;
  eligibility: string;
  requirements: Array<{
    item: string;
    reason: string;
    format: string;
    originalOrCopy: string;
  }>;
  steps: Array<{
    stepNumber: number;
    phase: string;
    description: string;
  }>;
  fees: string;
  timeline: string;
  lastCheckedDate: string;
  sourceStatus: string;
  active: boolean;
}

export interface ConsultationRequest {
  id: string;
  citizenId: string;
  citizenName?: string;
  lawyerProfileId: string;
  lawyerName?: string;
  caseId: string;
  caseTitle?: string;
  sharedDocIds: string[];
  sharedDraftIds: string[];
  consentGranted: boolean;
  consentTimestamp: string;
  citizenNote: string;
  status: 'pending' | 'accepted' | 'declined' | 'completed';
  lawyerNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorUserId: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface ReportedContent {
  id: string;
  userId: string;
  module: string;
  referenceId: string;
  reason: string;
  status: 'open' | 'reviewed' | 'resolved';
  adminNotes: string;
  createdAt: string;
}

export type NavSection =
  | 'dashboard'
  | 'ask'
  | 'documents-intel'
  | 'research'
  | 'services'
  | 'cases'
  | 'documents-library'
  | 'drafts'
  | 'reminders'
  | 'lawyers'
  | 'rights'
  | 'settings'
  | 'lawyer-workspace'
  | 'admin-workspace';
