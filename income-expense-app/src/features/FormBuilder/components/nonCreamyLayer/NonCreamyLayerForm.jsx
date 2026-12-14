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
import {
  computeYearTotalIncome,
  createEmptyYearlyBreakdown,
  getThreeYearLabelsFromFy,
} from '../../constants/nonCreamyLayerData';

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
    const patch = field && typeof field === 'object' ? field : { [field]: value };
    setTouched((prev) => {
      const next = { ...prev };
      Object.keys(patch).forEach((k) => {
        next[`${section}.${k}`] = true;
      });
      return next;
    });

    const nextData = {
      ...data,
      [section]: {
        ...(data?.[section] || {}),
        ...patch,
      },
    };

    // Auto-sync Family Members #1 (Father) and #2 (Mother) from Section 1
    // unless the user has manually overridden those fields.
    if (
      section === 'applicant' &&
      ('fatherName' in patch || 'motherName' in patch || 'occupation' in patch)
    ) {
      const prevApp = data?.applicant || {};
      const nextApp = nextData.applicant;
      const existing = Array.isArray(data?.panchanamu?.familyMembers)
        ? [...data.panchanamu.familyMembers]
        : [];
      const m0 = { name: '', age: '', relation: '', occupation: '', ...(existing[0] || {}) };
      const m1 = { name: '', age: '', relation: '', occupation: '', ...(existing[1] || {}) };

      if ('fatherName' in patch && (!m0.name || m0.name === prevApp.fatherName)) {
        m0.name = nextApp.fatherName || '';
        if (m0.name && !m0.relation) m0.relation = 'પિતા';
      }
      if ('occupation' in patch && (!m0.occupation || m0.occupation === prevApp.occupation)) {
        m0.occupation = nextApp.occupation || '';
      }
      if ('motherName' in patch && (!m1.name || m1.name === prevApp.motherName)) {
        m1.name = nextApp.motherName || '';
        if (m1.name && !m1.relation) m1.relation = 'માતા';
        if (m1.name && !m1.occupation) m1.occupation = 'ઘરકામ';
      }

      existing[0] = m0;
      existing[1] = m1;
      nextData.panchanamu = {
        ...(data?.panchanamu || {}),
        familyMembers: existing,
      };
    }

    // Auto-sync Mamlatdar Title from Taluka unless manually overridden.
    if (section === 'application' && 'taluka' in patch) {
      const prevTaluka = data?.application?.taluka || '';
      const curTitle = data?.declarations?.talatiMamlatdarTitle || '';
      if (!curTitle || curTitle === prevTaluka) {
        nextData.declarations = {
          ...(data?.declarations || {}),
          talatiMamlatdarTitle: nextData.application.taluka || '',
        };
      }
    }

    // Auto-sync Page 8 3-Year Breakdown column headers from Financial Year.
    if (section === 'application' && 'financialYear' in patch) {
      const labels = getThreeYearLabelsFromFy(nextData.application.financialYear);
      if (labels) {
        const current = Array.isArray(data?.affidavit?.yearlyBreakdown)
          ? data.affidavit.yearlyBreakdown
          : [];
        nextData.affidavit = {
          ...(data?.affidavit || {}),
          yearlyBreakdown: labels.map((label, idx) => ({
            ...createEmptyYearlyBreakdown(label),
            ...(current[idx] || {}),
            yearLabel: label,
          })),
        };
      }
    }

    onChange(nextData);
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
    const INCOME_SUM_FIELDS = new Set([
      'salary',
      'business',
      'profession',
      'agriculture',
      'wealthIncome',
      'otherIncome',
    ]);
    const next = current.map((item, idx) => {
      if (idx !== yearIndex) return item;
      const updated = { ...item, [field]: value };
      if (INCOME_SUM_FIELDS.has(field)) {
        updated.eligibleIncome = computeYearTotalIncome(updated);
      }
      return updated;
    });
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
          {/* <Tag color="blue" style={{ marginLeft: 8, fontSize: 10 }}>
            Auto-fills all 8 pages
          </Tag> */}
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
    /*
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
    */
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
          taluka={data?.application?.taluka}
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
    /*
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
    */
  ];

  return (
    <div className="fbs-form-pane">
      <div className="fbs-form-scroll">
        <Collapse
          activeKey={activeKeys}
          onChange={(keys) => setActiveKeys(Array.isArray(keys) ? keys : [keys])}
          bordered={false}
          items={items.map((item) => ({
            ...item,
            children: <div className="fbs-section-body">{item.children}</div>,
          }))}
          expandIconPosition="end"
        />
      </div>
    </div>
  );
}
