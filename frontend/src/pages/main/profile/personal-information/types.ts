
export interface SocialLinks {
  facebook: string;
  x: string;
  linkedin: string;
  instagram: string;
}

export interface PersonalInfo {
  avatarUrl: string;
  fullName: string;
  role: string;
  location: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  bio: string;

  age: number | "";
  gender: "male" | "female" | "other" | "";
  height: number | "";
  weight: number | "";
  activityLevel:
    | ""
    | "sedentary"
    | "light"
    | "moderate"
    | "active"
    | "very_active";
  medicalConditions: string[];
  allergies: string[];

  socialLinks: SocialLinks;
}

export interface PersonalInfoCardProps {
  data?: PersonalInfo;
  className?: string;
}

export interface InfoFieldProps {
  label: string;
  value: string;
  className?: string;
}

export interface SocialLinksProps {
  socialLinks: SocialLinks;
  className?: string;
}
