export const mockOrganizations = [
  {
    id: 1,
    name: "ABC College",
    sector: "Colleges",
    description:
      "Manage admissions, accounts and examination-related services.",
    location: "Kolhapur, Maharashtra",
  },
  {
    id: 2,
    name: "City Care Hospital",
    sector: "Hospitals",
    description:
      "Access patient registration and doctor consultation services.",
    location: "Kolhapur, Maharashtra",
  },
  {
    id: 3,
    name: "National Bank",
    sector: "Banks",
    description:
      "Get assistance with banking and customer support services.",
    location: "Pune, Maharashtra",
  },
  {
    id: 4,
    name: "District Service Center",
    sector: "Government Offices",
    description:
      "Access document and other public service facilities.",
    location: "Kolhapur, Maharashtra",
  },
  {
    id: 5,
    name: "Community Service Hub",
    sector: "Other Services",
    description:
      "Get help with general enquiries and community services.",
    location: "Sangli, Maharashtra",
  },
];

export const mockServices = {
  1: [
    {
      id: 101,
      name: "Admissions",
      description:
        "Admission enquiries, applications and document verification.",
      estimated_wait_minutes: 15,
    },
    {
      id: 102,
      name: "Accounts Section",
      description:
        "Fee payments, receipts and account-related enquiries.",
      estimated_wait_minutes: 10,
    },
    {
      id: 103,
      name: "Examination Section",
      description:
        "Examination forms, results and other exam-related support.",
      estimated_wait_minutes: 20,
    },
  ],
  2: [
    {
      id: 201,
      name: "Patient Registration",
      description:
        "New patient registration and appointment enquiries.",
      estimated_wait_minutes: 12,
    },
    {
      id: 202,
      name: "Doctor Consultation",
      description:
        "Queue for a scheduled doctor consultation.",
      estimated_wait_minutes: 25,
    },
  ],
  3: [
    {
      id: 301,
      name: "Cash Counter",
      description:
        "Cash deposits, withdrawals and other counter services.",
      estimated_wait_minutes: 8,
    },
    {
      id: 302,
      name: "Customer Support",
      description:
        "Assistance with accounts, cards and general banking queries.",
      estimated_wait_minutes: 15,
    },
  ],
  4: [
    {
      id: 401,
      name: "Document Services",
      description:
        "Document submissions, verification and public enquiries.",
      estimated_wait_minutes: 20,
    },
  ],
  5: [
    {
      id: 501,
      name: "General Help Desk",
      description:
        "General enquiries and community support.",
      estimated_wait_minutes: 10,
    },
  ],
};

export const sectorStyles = {
  Colleges: {
    icon: "▦",
    color: "bg-blue-50 text-blue-700",
  },
  Hospitals: {
    icon: "✚",
    color: "bg-rose-50 text-rose-600",
  },
  Banks: {
    icon: "▤",
    color: "bg-emerald-50 text-emerald-700",
  },
  "Government Offices": {
    icon: "▣",
    color: "bg-violet-50 text-violet-700",
  },
  "Other Services": {
    icon: "⋯",
    color: "bg-amber-50 text-amber-700",
  },
};