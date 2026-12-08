import { useState } from 'react';
import { Collapse, Tag } from 'antd';
import {
  Briefcase,
  FileCheck2,
  GraduationCap,
  Home,
  IndianRupee,
  User,
  UserCheck,
  Users,
} from 'lucide-react';
import { SectionIcon } from './FormPrimitives';
import CommonApplicantDetails from './CommonApplicantDetails';
import PersonalDetailsForm from './PersonalDetailsForm';
import EmploymentDetailsForm from './EmploymentDetailsForm';
import PropertyDetailsForm from './PropertyDetailsForm';
import IncomeDetailsForm from './IncomeDetailsForm';
import FamilyMembersTable from './FamilyMembersTable';
import SchoolCertificateTable from './SchoolCertificateTable';
import DeclarationForm from './DeclarationForm';

export default function NonCreamyLayerForm({ data, onChange, errors = {}, showAllErrors = false }) {
  const [activeKeys, setActiveKeys] = useState([
    'common',
    'personal',
    'income',
    'declarations',
  ]);
  const [touched, setTouched] = useState({});

  const getError = (key) => (showAllErrors || touched[key] ? errors[key] : undefined);

  const handleUpdate = (section, field, value) => {
    const errKey = `${section}.${field}`;
    setTouched((prev) => ({ ...prev, [errKey]: true }));
    onChange({
      ...data,
      [section]: {
        ...(data?.[section] || {}),
        [field]: value,
      },
    });
  };

  const handlePanchChange = (panchKey, field, value) => {
    onChange({
      ...data,
      panchanamu: {
        ...(data?.panchanamu || {}),
        [panchKey]: {
          ...(data?.panchanamu?.[panchKey] || {}),
          [field]: value,
        },
      },
    });
  };

  const handleUpdatePanchanamu = (field, value) => {
    onChange({
      ...data,
      panchanamu: {
        ...(data?.panchanamu || {}),
        [field]: value,
      },
    });
  };

  const handleFamilyChange = (nextMembers) => {
    onChange({
      ...data,
      panchanamu: {
        ...(data?.panchanamu || {}),
        familyMembers: nextMembers,
      },
    });
  };

  const handleUpdateSchool = (field, value) => {
    onChange({
      ...data,
      school: {
        ...(data?.school || {}),
        [field]: value,
      },
    });
  };

  const handleSchoolRecordsChange = (nextRecords) => {
    onChange({
      ...data,
      school: {
        ...(data?.school || {}),
        records: nextRecords,
      },
    });
  };

  const handleBreakdownChange = (yearIndex, field, value) => {
    const current = Array.isArray(data?.affidavit?.yearlyBreakdown)
      ? data.affidavit.yearlyBreakdown
      : [];
    const next = current.map((item, idx) =>
      idx === yearIndex ? { ...item, [field]: value } : item
    );
    onChange({
      ...data,
      affidavit: {
        ...(data?.affidavit || {}),
        yearlyBreakdown: next,
      },
    });
  };

  const items = [
    {
      key: 'common',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={UserCheck} />
          1. Common Applicant Details (Centralized)
          <Tag color="blue" style={{ marginLeft: 8, fontSize: 10 }}>
            Auto-fills all 8 pages
          </Tag>
        </span>
      ),
      children: (
        <CommonApplicantDetails
          applicant={data?.applicant}
          application={data?.application}
          income={data?.income}
          onUpdate={handleUpdate}
          getError={getError}
        />
      ),
    },
    {
      key: 'personal',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={User} />
          2. Personal Details (Page 1)
        </span>
      ),
      children: (
        <PersonalDetailsForm personal={data?.personal} onUpdate={handleUpdate} />
      ),
    },
    {
      key: 'employment',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={Briefcase} />
          3. Employment & Professional Status (Pages 1–2)
        </span>
      ),
      children: (
        <EmploymentDetailsForm employment={data?.employment} onUpdate={handleUpdate} />
      ),
    },
    {
      key: 'property',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={Home} />
          4. Property & Wealth Details (Pages 2–3)
        </span>
      ),
      children: (
        <PropertyDetailsForm property={data?.property} onUpdate={handleUpdate} />
      ),
    },
    {
      key: 'income',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={IndianRupee} />
          5. Income & 3-Year Breakdown (Pages 3 & 8)
        </span>
      ),
      children: (
        <IncomeDetailsForm
          income={data?.income}
          affidavit={data?.affidavit}
          onUpdate={handleUpdate}
          onBreakdownChange={handleBreakdownChange}
        />
      ),
    },
    {
      key: 'declarations',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={FileCheck2} />
          6. Undertaking, Talati Report & Affidavit (Pages 4, 5, 7)
        </span>
      ),
      children: (
        <DeclarationForm
          declarations={data?.declarations}
          affidavit={data?.affidavit}
          onUpdate={handleUpdate}
        />
      ),
    },
    {
      key: 'panchanamu',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={Users} />
          7. Appendix-3: Panchanamu & Family Members (Page 6)
        </span>
      ),
      children: (
        <FamilyMembersTable
          panchanamu={data?.panchanamu}
          applicant={data?.applicant}
          onUpdatePanchanamu={handleUpdatePanchanamu}
          onPanchChange={handlePanchChange}
          onFamilyChange={handleFamilyChange}
        />
      ),
    },
    {
      key: 'school',
      label: (
        <span className="fbs-section-title">
          <SectionIcon icon={GraduationCap} />
          8. Appendix-6: School Certificate (Pages 6–7)
        </span>
      ),
      children: (
        <SchoolCertificateTable
          school={data?.school}
          applicant={data?.applicant}
          onUpdateSchool={handleUpdateSchool}
          onRecordsChange={handleSchoolRecordsChange}
        />
      ),
    },
  ];

  return (
    <Collapse
      className="fbs-sections"
      activeKey={activeKeys}
      onChange={(keys) => setActiveKeys(Array.isArray(keys) ? keys : [keys])}
      items={items}
      expandIconPosition="end"
    />
  );
}
