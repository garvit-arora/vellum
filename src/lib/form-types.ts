export type FormBlockType =
  | "short_text"
  | "long_text"
  | "multiple_choice"
  | "checkboxes"
  | "dropdown"
  | "number"
  | "email"
  | "link"
  | "date"
  | "rating"
  | "heading1"
  | "heading2"
  | "text"
  | "divider";

export interface FormBlock {
  id: string;
  type: FormBlockType;
  label: string;
  placeholder?: string;
  required?: boolean;
  options?: string[];
}

export interface FormSubmissionRecord {
  id: string;
  formId: string;
  name: string;
  email: string;
  linkedin?: string;
  github?: string;
  experience?: string;
  preferredDate?: string;
  answers?: Record<string, string | string[] | number>;
  inviteSent: boolean;
  submittedAt: string;
}

export interface JobFormRecord {
  id: string;
  headlinePrefix: string;
  headlineAccent: string;
  kitId: string;
  roleName: string;
  companyName: string;
  description: string;
  autoSendInvite: boolean;
  askLinkedin: boolean;
  askGithub: boolean;
  askExperience: boolean;
  askDate: boolean;
  blocks?: FormBlock[];
  submissions: FormSubmissionRecord[];
  createdAt: string;
  updatedAt: string;
}

export function defaultFormBlocks(): FormBlock[] {
  return [
    {
      id: "blk-name",
      type: "short_text",
      label: "Full name",
      placeholder: "Enter your full name",
      required: true,
    },
    {
      id: "blk-email",
      type: "email",
      label: "Email",
      placeholder: "you@example.com",
      required: true,
    },
    {
      id: "blk-linkedin",
      type: "link",
      label: "LinkedIn",
      placeholder: "linkedin.com/in/your-profile",
      required: false,
    },
    {
      id: "blk-exp",
      type: "long_text",
      label: "Tell us about a technical project you built",
      placeholder: "Architecture, scale, trade-offs, and your role...",
      required: false,
    },
    {
      id: "blk-date",
      type: "date",
      label: "Preferred interview date",
      required: false,
    },
  ];
}
