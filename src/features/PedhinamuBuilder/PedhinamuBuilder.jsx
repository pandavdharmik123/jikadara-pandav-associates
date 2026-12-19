import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import useTableQueryState, { useBuilderUrlActions, useBuilderViewSync, useClampTablePage } from '../../hooks/useTableQueryState';
import {
  Button,
  Card,
  Popconfirm,
  Space,
  Table,
  Typography,
  message,
  Select,
  Tooltip,
  Dropdown,
  Modal,
  Input,
  Tag
} from 'antd';
import {
  ArrowLeft,
  Edit3,
  Plus,
  Search,
  X,
  Save,
  Printer,
  Download,
  FolderOpen,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  FileCheck,
  ChevronDown,
  PanelLeft,
  PanelLeftClose,
  RefreshCw,
  Copy,
  Cloud,
  MoreVertical,
  Trash2
} from 'lucide-react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { toSvg, toPng } from 'html-to-image';

import PedhinamuForm from './components/PedhinamuForm';
import PedhinamuPrintDocument from './components/PedhinamuPrintDocument';
import SelfDeclarationDocument from './components/SelfDeclarationDocument';
import ApplicationDocument from './components/ApplicationDocument';
import SavedDraftsModal from './components/SavedDraftsModal';
import SavePedhinamuModal from './components/SavePedhinamuModal';
import GhanshyamInput from './components/GhanshyamInput';
import { PedhinamuInputModeContext } from './inputModeContext';

import { DEFAULT_PEDHINAMU_DATA, createBlankPedhinamuData } from './constants/pedhinamuTemplate';
import { SAMPLE_MADHUBHAI_DATA } from './constants/sampleMadhubhaiData';
import { normalizeFamilyTree, updateNodePosition, updateMultipleNodePositions, updateNodeSize, updateNodeFontSize } from './utils/treeModel';
import { ensureUnicode } from './utils/unicodeUtils';
import { downloadAllPedhinamuZip, generateA4PortraitPdf } from './utils/exportZipBundle';
import TransliterateInput from '../../components/TransliterateInput';
import api from '../../services/api';

import './styles/pedhinamu.scss';

const { Title, Text } = Typography;

export default function PedhinamuBuilder({ currentAccentColor }) {
  const printDocRef = useRef(null);
  const viewportRef = useRef(null);
  const previewPaneRef = useRef(null);
  const exportPage1Ref = useRef(null);
  const exportPage2Ref = useRef(null);
  const exportSelfDeclarationRef = useRef(null);
  const exportApplicationRef = useRef(null);

  // Active document preview mode: 'pedhinamu' (default) | 'declaration' | 'application'
  const [selectedDocumentView, setSelectedDocumentView] = useState('pedhinamu');

  // Active document data (defaulting to sample data for quick inspection & instant demo)
  const [data, setData] = useState(() => {
    const saved = localStorage.getItem('pedhinamu_active_data');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const normTree = normalizeFamilyTree(parsed.tree, parsed.deceased);
        const activeDeceasedName = normTree?.rootNode?.name || parsed.deceased?.name || '';
        return {
          pedhinamuType: parsed.pedhinamuType || 'DECEASED',
          ...parsed,
          deceased: {
            ...parsed.deceased,
            name: activeDeceasedName
          },
          tree: normTree
        };
      } catch (e) {
        console.error(e);
      }
    }
    return SAMPLE_MADHUBHAI_DATA;
  });

  const [selectedNodeId, setSelectedNodeId] = useState('root');
  const [selectedNodeIds, setSelectedNodeIds] = useState(['root']);

  const handleSelectNode = useCallback((id, multiIds) => {
    setSelectedNodeId(id);
    if (multiIds && Array.isArray(multiIds)) {
      setSelectedNodeIds(multiIds);
    } else if (id) {
      setSelectedNodeIds([id]);
    } else {
      setSelectedNodeIds([]);
    }
  }, []);

  const [draftTitle, setDraftTitle] = useState(() => {
    const saved = localStorage.getItem('pedhinamu_active_draft_title');
    if (saved && saved !== 'મધુભાઇ પરશોતમભાઇ જીકાદરા - પેઢીનામું') {
      return saved;
    }
    return '';
  });
  const [draftId, setDraftId] = useState(() => {
    return localStorage.getItem('pedhinamu_active_draft_id') || null;
  });
  const [saveModalVisible, setSaveModalVisible] = useState(false);
  const [fontMode, setFontMode] = useState(() => {
    return localStorage.getItem('pedhinamu_font_mode') || 'ghanshyam';
  });
  const [zoom, setZoom] = useState(0.8);
  const [activePage, setActivePage] = useState('all'); // 'all' | '1' | '2'
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [draftsModalVisible, setDraftsModalVisible] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // List-first workflow state
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'builder'
  const [savedList, setSavedList] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const skipNextDirtyRef = useRef(true);

  const { enterBuilderInUrl, exitBuilderInUrl } = useBuilderUrlActions();

  const {
    page,
    pageSize,
    search: listSearch,
    filters: listFilters,
    setPage,
    setSearch: setListSearch,
    setFilter: setListFilter,
    getPaginationProps,
  } = useTableQueryState({
    defaultPageSize: 10,
    defaultFilters: { type: 'ALL' },
  });
  const listTypeFilter = listFilters.type || 'ALL';

  const filteredList = useMemo(() => {
    return savedList.filter((item) => {
      if (listTypeFilter !== 'ALL' && item.pedhinamuType !== listTypeFilter) {
        return false;
      }
      if (!listSearch.trim()) return true;
      const q = listSearch.toLowerCase();
      return (
        (item.title || '').toLowerCase().includes(q) ||
        (item.applicantName || '').toLowerCase().includes(q) ||
        (item.deceasedName || '').toLowerCase().includes(q) ||
        (item.moje || '').toLowerCase().includes(q) ||
        (item.taluka || '').toLowerCase().includes(q)
      );
    });
  }, [savedList, listTypeFilter, listSearch]);

  useClampTablePage({
    page,
    pageSize,
    total: filteredList.length,
    isLoading: listLoading,
    setPage,
  });

  const fetchSavedPedhinamus = useCallback(async () => {
    setListLoading(true);
    try {
      const res = await api.get('/pedhinamu');
      if (res.data && res.data.pedhinamus) {
        setSavedList(
          res.data.pedhinamus.map((d) => ({
            id: d.id,
            title: ensureUnicode(d.title) || 'Untitled Pedhinamu',
            applicantName: ensureUnicode(d.applicantName || d.documentData?.applicant?.name) || '-',
            deceasedName: ensureUnicode(d.deceasedName || d.documentData?.deceased?.name || d.documentData?.tree?.rootNode?.name) || '-',
            moje: ensureUnicode(d.documentData?.general?.moje) || '-',
            taluka: ensureUnicode(d.documentData?.general?.taluka) || '-',
            pedhinamuType: d.documentData?.pedhinamuType || 'DECEASED',
            documentData: d.documentData,
            updatedAt: d.updatedAt
          }))
        );
      } else {
        setSavedList([]);
      }
    } catch (err) {
      console.error('Could not fetch pedhinamu list:', err);
      message.error('Failed to load saved Pedhinamu documents');
      setSavedList([]);
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSavedPedhinamus();
  }, [fetchSavedPedhinamus]);

  // Track unsaved changes while editing in builder mode
  useEffect(() => {
    if (viewMode !== 'builder') return;
    if (skipNextDirtyRef.current) {
      skipNextDirtyRef.current = false;
      return;
    }
    setIsDirty(true);
  }, [data, viewMode]);

  // Autosave to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('pedhinamu_active_data', JSON.stringify(data));
    } catch (err) {
      console.warn('Autosave quota exceeded:', err);
    }
  }, [data]);

  useEffect(() => {
    localStorage.setItem('pedhinamu_font_mode', fontMode);
  }, [fontMode]);

  useEffect(() => {
    if (draftId) {
      localStorage.setItem('pedhinamu_active_draft_id', draftId);
    } else {
      localStorage.removeItem('pedhinamu_active_draft_id');
    }
  }, [draftId]);

  useEffect(() => {
    if (draftTitle) {
      localStorage.setItem('pedhinamu_active_draft_title', draftTitle);
    }
  }, [draftTitle]);

  useEffect(() => {
    try {
      localStorage.removeItem('pedhinamu_saved_drafts');
    } catch (_) { }
  }, []);

  // Fit to screen width helper
  const handleFitToScreen = useCallback(() => {
    if (viewportRef.current) {
      const containerWidth = viewportRef.current.clientWidth - 64;
      const baseWidth = selectedDocumentView === 'pedhinamu' ? 1344 : 794;
      const targetScale = Math.min(1.2, Math.max(0.35, (containerWidth / baseWidth) * 0.95));
      setZoom(Number(targetScale.toFixed(2)));
    }
  }, [selectedDocumentView]);

  // Fit to screen width on mount
  useEffect(() => {
    handleFitToScreen();
  }, [handleFitToScreen]);

  // Auto fit when toggling sidebar
  useEffect(() => {
    const timer = setTimeout(() => {
      handleFitToScreen();
    }, 300);
    return () => clearTimeout(timer);
  }, [isSidebarCollapsed, handleFitToScreen]);

  // Handle Ctrl/Cmd + Wheel zoom in preview section with focal point preservation
  useEffect(() => {
    const previewEl = previewPaneRef.current;
    const viewportEl = viewportRef.current;
    if (!previewEl) return;

    const handleWheel = (e) => {
      // Intercept Ctrl/Cmd + Wheel or Trackpad Pinch
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();

        let delta = 0;
        if (Math.abs(e.deltaY) >= 40) {
          // Discrete mouse wheel notches
          delta = e.deltaY < 0 ? 0.08 : -0.08;
        } else {
          // Trackpad pinch-to-zoom (continuous smooth deltaY)
          delta = -e.deltaY * 0.003;
        }

        setZoom((prevZoom) => {
          const nextZoom = Number(Math.min(2.0, Math.max(0.3, prevZoom + delta)).toFixed(2));
          if (nextZoom === prevZoom) return prevZoom;

          // Keep point under cursor stable while zooming
          if (viewportEl) {
            const rect = viewportEl.getBoundingClientRect();
            const offsetX = e.clientX - rect.left;
            const offsetY = e.clientY - rect.top;
            const ratio = nextZoom / prevZoom;
            viewportEl.scrollLeft = Math.max(0, Math.round((viewportEl.scrollLeft + offsetX) * ratio - offsetX));
            viewportEl.scrollTop = Math.max(0, Math.round((viewportEl.scrollTop + offsetY) * ratio - offsetY));
          }

          return nextZoom;
        });
      }
    };

    previewEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      previewEl.removeEventListener('wheel', handleWheel);
    };
  }, []);

  // Handle node repositioning via drag on canvas (supports single node or batch map)
  const handleNodeMove = useCallback((nodeIdOrPositions, newX, newY) => {
    setData((prev) => {
      const normalized = normalizeFamilyTree(prev.tree, prev.deceased);
      let updatedRoot;
      if (typeof nodeIdOrPositions === 'object' && nodeIdOrPositions !== null) {
        updatedRoot = updateMultipleNodePositions(normalized.rootNode, nodeIdOrPositions);
      } else {
        updatedRoot = updateNodePosition(normalized.rootNode, nodeIdOrPositions, newX, newY);
      }
      return {
        ...prev,
        tree: { rootNode: updatedRoot }
      };
    });
  }, []);

  // Resize a node's box width from drag-resize handles in the canvas
  const handleNodeResize = useCallback((nodeId, updates) => {
    setData((prev) => {
      const normalized = normalizeFamilyTree(prev.tree, prev.deceased);
      const updatedRoot = updateNodeSize(normalized.rootNode, nodeId, updates);
      return { ...prev, tree: { rootNode: updatedRoot } };
    });
  }, []);

  // Change font size for a specific node
  const handleNodeFontSizeChange = useCallback((nodeId, fontSize) => {
    setData((prev) => {
      const normalized = normalizeFamilyTree(prev.tree, prev.deceased);
      const updatedRoot = updateNodeFontSize(normalized.rootNode, nodeId, fontSize);
      return { ...prev, tree: { rootNode: updatedRoot } };
    });
  }, []);

  // Switch Pedhinamu Type (ALIVE / DECEASED) without destroying family tree
  const handleTypeChange = (newType) => {
    setData((prev) => {
      const isAlive = newType === 'ALIVE';
      let updatedRoot = prev.tree?.rootNode;
      if (updatedRoot) {
        updatedRoot = {
          ...updatedRoot,
          deceased: !isAlive
        };
      }

      return {
        ...prev,
        pedhinamuType: newType,
        tree: updatedRoot ? { ...prev.tree, rootNode: updatedRoot } : prev.tree
      };
    });

    // message.success(
    //   newType === 'ALIVE'
    //     ? 'Pedhinamu mode switched to: 🟢 Alive / હયાતી (Hayati template loaded)'
    //     : 'Pedhinamu mode switched to: 🔴 Deceased / અવસાન પામેલ'
    // );
  };

  // Auto-arrange tree coordinates
  const handleAutoArrange = () => {
    setData((prev) => {
      const normalized = normalizeFamilyTree(prev.tree, prev.deceased);
      function clearPositions(node) {
        if (!node) return node;
        return {
          ...node,
          position: null,
          children: (node.children || []).map(clearPositions)
        };
      }

      return {
        ...prev,
        tree: { rootNode: clearPositions(normalized.rootNode) }
      };
    });
    message.success('Family Tree auto-arranged to symmetrical layout');
  };

  // Reset to empty template
  const handleReset = () => {
    Modal.confirm({
      title: 'Reset Pedhinamu Form?',
      content: 'This will clear all fields to empty defaults. Any unsaved progress will be lost.',
      okText: 'Reset Form',
      okType: 'danger',
      onOk: () => {
        const blankData = createBlankPedhinamuData(data.pedhinamuType || 'DECEASED');
        setData(blankData);
        setSelectedNodeId('root');
        setSelectedNodeIds(['root']);
        setDraftTitle('');
        setDraftId(null);
        localStorage.removeItem('pedhinamu_active_draft_title');
        localStorage.removeItem('pedhinamu_active_draft_id');
        localStorage.setItem('pedhinamu_active_data', JSON.stringify(blankData));
        message.info('Form reset to blank template');
      }
    });
  };

  // Execute Save draft directly to PostgreSQL database
  const executeSaveDraft = async ({ title, saveAsNew = false }) => {
    setIsSaving(true);
    const applicantNameUni = ensureUnicode(data.applicant?.name) || '';
    const activeDeceasedName = data.tree?.rootNode?.name || data.deceased?.name || '';
    const deceasedNameUni = ensureUnicode(activeDeceasedName) || '';
    const primaryPersonUni = data.pedhinamuType === 'ALIVE'
      ? (applicantNameUni || deceasedNameUni)
      : (deceasedNameUni || applicantNameUni);

    const fallbackTitle = primaryPersonUni ? `${primaryPersonUni} - પેઢીનામું` : 'Untitled Pedhinamu';
    const finalTitle = (title || draftTitle || fallbackTitle).trim();
    const isNew = saveAsNew || !draftId || draftId.startsWith('draft-');

    const payloadData = {
      ...data,
      deceased: {
        ...data.deceased,
        name: activeDeceasedName
      }
    };

    try {
      if (!isNew && draftId) {
        const res = await api.put(`/pedhinamu/${draftId}`, {
          title: finalTitle,
          applicantName: applicantNameUni,
          deceasedName: deceasedNameUni,
          documentData: payloadData
        });
        if (res.data?.pedhinamu) {
          setDraftId(res.data.pedhinamu.id);
        }
        message.success(`Updated "${finalTitle}" in database!`);
      } else {
        const res = await api.post('/pedhinamu', {
          title: finalTitle,
          applicantName: applicantNameUni,
          deceasedName: deceasedNameUni,
          documentData: payloadData
        });
        if (res.data?.pedhinamu?.id) {
          setDraftId(res.data.pedhinamu.id);
        }
        message.success(`Saved "${finalTitle}" to database!`);
      }

      // Clean up any old legacy local storage draft backups
      try {
        localStorage.removeItem('pedhinamu_saved_drafts');
      } catch (_) { }

      setDraftTitle(finalTitle);
      setIsDirty(false);
      setSaveModalVisible(false);
    } catch (err) {
      console.error('Database save error:', err);
      message.error(err.response?.data?.error || 'Failed to save to database');
    } finally {
      setIsSaving(false);
    }
  };

  // Save handler (shortcut or toolbar button click) -> Prompt user for title
  const handleSaveClick = () => {
    setSaveModalVisible(true);
  };

  // Load selected draft with its ID
  const handleLoadDraft = (draftData, title, id = null) => {
    const normTree = normalizeFamilyTree(draftData.tree, draftData.deceased);
    const activeDeceasedName = normTree?.rootNode?.name || draftData.deceased?.name || '';
    const normalized = {
      pedhinamuType: draftData.pedhinamuType || 'DECEASED',
      ...draftData,
      deceased: {
        ...draftData.deceased,
        name: activeDeceasedName
      },
      tree: normTree
    };
    skipNextDirtyRef.current = true;
    setData(normalized);
    setSelectedNodeId('root');
    setSelectedNodeIds(['root']);
    setDraftTitle(title || '');
    setDraftId(id || null);
    setIsDirty(false);
  };

  const handleNewPedhinamu = () => {
    const blankData = createBlankPedhinamuData('DECEASED');
    skipNextDirtyRef.current = true;
    setData(blankData);
    setSelectedNodeId('root');
    setSelectedNodeIds(['root']);
    setDraftTitle('');
    setDraftId(null);
    setIsDirty(false);
    setViewMode('builder');
    enterBuilderInUrl('');
  };

  const handleEditPedhinamu = useCallback(async (record, { syncUrl = true } = {}) => {
    try {
      let docData = record.documentData;
      let docTitle = record.title;
      if (!docData) {
        const res = await api.get(`/pedhinamu/${record.id}`);
        docData = res.data?.pedhinamu?.documentData;
        docTitle = docTitle || res.data?.pedhinamu?.title;
      }
      if (docData) {
        handleLoadDraft(docData, docTitle, record.id);
        setViewMode('builder');
        if (syncUrl) enterBuilderInUrl(record.id);
      } else {
        message.error('Document data not found');
      }
    } catch (err) {
      console.error(err);
      message.error('Failed to load Pedhinamu');
    }
  }, [enterBuilderInUrl]);

  useBuilderViewSync({
    mode: viewMode,
    listModeValue: 'list',
    onReturnToList: useCallback(() => setViewMode('list'), []),
    onOpenFromUrl: useCallback((docId) => handleEditPedhinamu({ id: docId }, { syncUrl: false }), [handleEditPedhinamu]),
  });

  const handleClonePedhinamu = async (record) => {
    try {
      await api.post(`/pedhinamu/${record.id}/clone`);
      message.success(`Duplicated "${record.title}"`);
      fetchSavedPedhinamus();
    } catch (err) {
      console.error(err);
      message.error('Failed to duplicate Pedhinamu');
    }
  };

  const handleDeletePedhinamu = async (record) => {
    try {
      await api.delete(`/pedhinamu/${record.id}`);
      message.success('Pedhinamu moved to Recycle Bin');
      fetchSavedPedhinamus();
    } catch (err) {
      console.error(err);
      message.error('Failed to delete Pedhinamu');
    }
  };

  const handleBackToList = () => {
    if (isDirty) {
      Modal.confirm({
        title: 'Unsaved Changes',
        content: 'If you go back, any unsaved changes will be lost. Do you really want to go back?',
        okText: 'Yes, Go Back',
        okButtonProps: { danger: true },
        cancelText: 'Cancel',
        onOk: () => {
          setIsDirty(false);
          setViewMode('list');
          exitBuilderInUrl();
          fetchSavedPedhinamus();
        }
      });
      return;
    }
    setViewMode('list');
    exitBuilderInUrl();
    fetchSavedPedhinamus();
  };

  // Keyboard shortcut Ctrl+S / Cmd+S to save
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        setSaveModalVisible(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);



  // SVG Export: Converts both pages to crisp scalable vector SVG with inlined Ghanshyam font
  const handleDownloadSVG = async () => {
    setIsExporting(true);
    message.loading({
      content: 'Generating vector SVG (both pages)...',
      key: 'svg-export',
      duration: 0
    });

    try {
      // Wait for fonts
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      await new Promise((resolve) => setTimeout(resolve, 200));

      const page1El =
        exportPage1Ref.current?.querySelector('.pedhinamu-page-1') ||
        printDocRef.current?.querySelector('.pedhinamu-page-1');
      const page2El =
        exportPage2Ref.current?.querySelector('.pedhinamu-page-2') ||
        printDocRef.current?.querySelector('.pedhinamu-page-2');

      if (!page1El || !page2El) {
        throw new Error('Could not locate Page 1 or Page 2 elements for SVG export.');
      }

      // html-to-image options:
      // - skipFonts:false  → inlines local fonts (Ghanshyam TTF)
      // - filter: skip cross-origin Google Fonts <link> nodes to suppress CORS SecurityError
      const svgOptions = {
        backgroundColor: '#ffffff',
        pixelRatio: 2,
        width: 1344,
        height: 816,
        skipFonts: false,
        style: {
          WebkitFontSmoothing: 'antialiased',
          textRendering: 'geometricPrecision'
        },
        filter: (node) => {
          if (node.tagName === 'LINK' && node.rel === 'stylesheet') {
            const href = node.href || '';
            if (href.includes('fonts.googleapis.com') || href.includes('fonts.gstatic.com')) {
              return false;
            }
          }
          return true;
        }
      };

      // Capture both pages as standalone SVG data URIs.
      // toSvg() returns URL-encoded data URI: "data:image/svg+xml,<encoded>" — used directly as <image href>.
      const [svg1DataUrl, svg2DataUrl] = await Promise.all([
        toSvg(page1El, svgOptions),
        toSvg(page2El, svgOptions)
      ]);

      // Combine into a single 2-page vertical SVG (Page 1 on top, Page 2 below)
      // Each page is 1344 x 816 px at pixelRatio=2, representing 14in x 8.5in
      const docName = data.applicant?.name || 'Document';
      const combinedSvgParts = [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"',
        '  width="1344" height="1680" viewBox="0 0 1344 1680">',
        `  <desc>Pedhinamu - ${docName} | Generated by Jikadara &amp; Pandav Associates</desc>`,
        '  <!-- Page 1 (Legal Landscape 14in x 8.5in) -->',
        '  <g id="page-1">',
        `    <image href="${svg1DataUrl}" x="0" y="0" width="1344" height="816" />`,
        '  </g>',
        '  <!-- Page 2 (Legal Landscape 14in x 8.5in) -->',
        '  <g id="page-2" transform="translate(0,840)">',
        `    <image href="${svg2DataUrl}" x="0" y="0" width="1344" height="816" />`,
        '  </g>',
        '</svg>'
      ];
      const combinedSvg = combinedSvgParts.join('\n');

      // Trigger file download
      const blob = new Blob([combinedSvg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${data.applicant?.name || 'Pedhinamu'}_Document.svg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      message.success({
        content: 'SVG downloaded! Open in any browser or Inkscape for 100% vector sharpness.',
        key: 'svg-export',
        duration: 4
      });
    } catch (err) {
      console.error('SVG export failed:', err);
      message.error({
        content: 'SVG export failed. Please try again.',
        key: 'svg-export'
      });
    } finally {
      setIsExporting(false);
    }
  };

  // PDF Export via html-to-image toPng at 576 DPI → jsPDF
  // Using toPng with pixelRatio:6 renders the DOM at 6× native density in one pass.
  // This is sharper than SVG→Canvas upscaling because the browser rasterizes
  // the font glyphs at full 576 DPI resolution with no intermediate upscale blur.
  const handleDownloadPDF = async () => {
    setIsExporting(true);
    message.loading({
      content: 'Generating crystal-clear 576 DPI PDF...',
      key: 'pdf-export',
      duration: 0
    });

    try {
      // 1. Wait for fonts
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      await new Promise((resolve) => setTimeout(resolve, 200));

      // 2. Identify Page 1 and Page 2 elements
      const page1El =
        exportPage1Ref.current?.querySelector('.pedhinamu-page-1') ||
        printDocRef.current?.querySelector('.pedhinamu-page-1');
      const page2El =
        exportPage2Ref.current?.querySelector('.pedhinamu-page-2') ||
        printDocRef.current?.querySelector('.pedhinamu-page-2');

      if (!page1El || !page2El) {
        throw new Error('Could not locate Page 1 or Page 2 elements for export.');
      }

      // 3. Ensure embedded photos are loaded
      const images = [
        ...Array.from(page1El.querySelectorAll('img')),
        ...Array.from(page2El.querySelectorAll('img'))
      ];
      await Promise.all(
        images.map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise((resolve) => {
            img.onload = resolve;
            img.onerror = resolve;
          });
        })
      );

      // 4. Capture at 576 DPI (pixelRatio:6 × 96 screen DPI)
      //    Output canvas: 8064 × 4896 px per page
      //    Sharp even at 400% PDF zoom on Retina displays
      const pngOptions = {
        backgroundColor: '#ffffff',
        pixelRatio: 6,
        width: 1344,
        height: 816,
        skipFonts: false,
        style: {
          WebkitFontSmoothing: 'antialiased',
          MozOsxFontSmoothing: 'grayscale',
          textRendering: 'geometricPrecision'
        },
        filter: (node) => {
          if (node.tagName === 'LINK' && node.rel === 'stylesheet') {
            const href = node.href || '';
            if (href.includes('fonts.googleapis.com') || href.includes('fonts.gstatic.com')) {
              return false;
            }
          }
          return true;
        }
      };

      message.loading({ content: 'Rendering at 576 DPI...', key: 'pdf-export', duration: 0 });
      const [page1Png, page2Png] = await Promise.all([
        toPng(page1El, pngOptions),
        toPng(page2El, pngOptions)
      ]);

      // 5. Build PDF (Legal Landscape 14in × 8.5in = 1008pt × 612pt)
      message.loading({ content: 'Building PDF...', key: 'pdf-export', duration: 0 });
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'pt',
        format: [1008, 612],
        compress: true
      });

      pdf.addImage(page1Png, 'PNG', 0, 0, 1008, 612, undefined, 'FAST');
      pdf.addPage([1008, 612], 'landscape');
      pdf.addImage(page2Png, 'PNG', 0, 0, 1008, 612, undefined, 'FAST');

      const filename = `${data.applicant?.name || 'Pedhinamu'}_Document.pdf`;
      pdf.save(filename);

      message.success({
        content: 'PDF downloaded at 576 DPI — crystal clear at any zoom!',
        key: 'pdf-export',
        duration: 3
      });
    } catch (err) {
      console.error('PDF export failed:', err);
      message.error({
        content: 'Failed to generate PDF. Please try again.',
        key: 'pdf-export'
      });
    } finally {
      setIsExporting(false);
    }
  };

  // Download Self-Declaration as standalone crisp PDF
  const handleDownloadSelfDeclarationPDF = async () => {
    setIsExporting(true);
    message.loading({
      content: 'Generating Self-Declaration PDF...',
      key: 'self-decl-export',
      duration: 0
    });
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      await new Promise((resolve) => setTimeout(resolve, 200));

      const el = exportSelfDeclarationRef.current;
      if (!el) throw new Error('Self Declaration element not found');

      const pdf = await generateA4PortraitPdf(el, 'Self Declaration');
      pdf.save(`${data.applicant?.name || 'Applicant'}_Self_Declaration.pdf`);

      message.success({
        content: 'Self-Declaration PDF downloaded successfully!',
        key: 'self-decl-export',
        duration: 3
      });
    } catch (err) {
      console.error(err);
      message.error({
        content: 'Failed to generate Self-Declaration PDF',
        key: 'self-decl-export'
      });
    } finally {
      setIsExporting(false);
    }
  };

  // Download Application to Talati as standalone crisp PDF
  const handleDownloadApplicationPDF = async () => {
    setIsExporting(true);
    message.loading({
      content: 'Generating Application PDF...',
      key: 'app-export',
      duration: 0
    });
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      await new Promise((resolve) => setTimeout(resolve, 200));

      const el = exportApplicationRef.current;
      if (!el) throw new Error('Application element not found');

      const pdf = await generateA4PortraitPdf(el, 'Application');
      pdf.save(`${data.applicant?.name || 'Applicant'}_Application.pdf`);

      message.success({
        content: 'Application PDF downloaded successfully!',
        key: 'app-export',
        duration: 3
      });
    } catch (err) {
      console.error(err);
      message.error({
        content: 'Failed to generate Application PDF',
        key: 'app-export'
      });
    } finally {
      setIsExporting(false);
    }
  };

  // Download Complete Set as a ZIP Archive (Pedhinamu + Self-Declaration + Application)
  const handleDownloadAllZip = async () => {
    setIsExporting(true);
    message.loading({
      content: 'Preparing Complete Pedhinamu ZIP Package...',
      key: 'zip-export',
      duration: 0
    });
    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));

      const page1El =
        exportPage1Ref.current?.querySelector('.pedhinamu-page-1') ||
        printDocRef.current?.querySelector('.pedhinamu-page-1');
      const page2El =
        exportPage2Ref.current?.querySelector('.pedhinamu-page-2') ||
        printDocRef.current?.querySelector('.pedhinamu-page-2');
      const selfDeclEl = exportSelfDeclarationRef.current;
      const appEl = exportApplicationRef.current;

      if (!page1El || !page2El || !selfDeclEl || !appEl) {
        throw new Error('Could not locate all document elements for export.');
      }

      await downloadAllPedhinamuZip({
        applicantName: data.applicant?.name || 'Pedhinamu',
        page1El,
        page2El,
        selfDeclarationEl: selfDeclEl,
        applicationEl: appEl,
        onProgress: (msg) => {
          message.loading({ content: msg, key: 'zip-export', duration: 0 });
        }
      });

      message.success({
        content: 'Complete Pedhinamu ZIP downloaded successfully with all 3 documents!',
        key: 'zip-export',
        duration: 4
      });
    } catch (err) {
      console.error('ZIP export failed:', err);
      message.error({
        content: 'Failed to generate ZIP package. Please try again.',
        key: 'zip-export'
      });
    } finally {
      setIsExporting(false);
    }
  };
  if (viewMode === 'list') {
    const columns = [
      {
        title: 'Document Title',
        dataIndex: 'title',
        key: 'title',
        width: 400,
        render: (text, record) => (
          <div style={{ width: '100%' }}>
            <Button
              type="link"
              style={{
                padding: 0,
                fontWeight: 600,
                height: 'auto',
                textAlign: 'left',
                whiteSpace: 'normal',
                wordBreak: 'break-word',
                lineHeight: 1.35
              }}
              onClick={() => handleEditPedhinamu(record)}
            >
              {text || 'Untitled Pedhinamu'}
            </Button>
            {record.moje !== '-' && (
              <div style={{ fontSize: 12, color: '#64748b' }}>
                {record.moje}{record.taluka !== '-' ? `, ${record.taluka}` : ''}
              </div>
            )}
          </div>
        )
      },
      {
        title: 'Type',
        dataIndex: 'pedhinamuType',
        key: 'pedhinamuType',
        width: 150,
        align: 'center',
        render: (val) => (
          <Tag color={val === 'ALIVE' ? 'green' : 'volcano'}>
            {val === 'ALIVE' ? 'Alive (હયાતી)' : 'Deceased (અવસાન)'}
          </Tag>
        )
      },
      {
        title: 'Applicant',
        dataIndex: 'applicantName',
        key: 'applicantName',
        render: (val) => val || '-'
      },
      {
        title: 'Root / Deceased Person',
        dataIndex: 'deceasedName',
        key: 'deceasedName',
        render: (val) => val || '-'
      },
      // {
      //   title: 'Last Updated',
      //   dataIndex: 'updatedAt',
      //   key: 'updatedAt',
      //   width: 150,
      //   render: (val) => (val ? new Date(val).toLocaleDateString('en-IN') : '-')
      // },
      {
        title: 'Actions',
        key: 'actions',
        width: 170,
        align: 'right',
        render: (_, record) => (
          <Space size={4}>
            <Tooltip title="Edit Pedhinamu">
              <Button
                type="text"
                size="small"
                icon={<Edit3 size={15} />}
                onClick={() => handleEditPedhinamu(record)}
              />
            </Tooltip>
            <Tooltip title="Duplicate">
              <Button
                type="text"
                size="small"
                icon={<Copy size={15} />}
                onClick={() => handleClonePedhinamu(record)}
              />
            </Tooltip>
            <Popconfirm
              title="Delete Pedhinamu?"
              description="This will move the document to the Recycle Bin."
              okText="Delete"
              okButtonProps={{ danger: true }}
              onConfirm={() => handleDeletePedhinamu(record)}
            >
              <Tooltip title="Delete">
                <Button type="text" size="small" danger icon={<Trash2 size={15} />} />
              </Tooltip>
            </Popconfirm>
          </Space>
        )
      }
    ];

    return (
      <div style={{ padding: '16px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Title level={3} style={{ margin: 0, fontWeight: 700, color: '#0f172a' }}>
              Pedhinamu Builder
            </Title>
            <Tag color="blue" style={{ borderRadius: 999, fontWeight: 600, fontSize: 12, padding: '2px 10px', margin: 0 }}>
              ({savedList.length})
            </Tag>
          </div>
          <Button
            type="primary"
            icon={<Plus size={16} />}
            onClick={handleNewPedhinamu}
          >
            Add New Pedhinamu
          </Button>
        </div>

        <Card
          styles={{ body: { padding: 0 } }}
          style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid #e2e8f0' }}
        >
          <div
            style={{
              padding: '14px 16px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
              borderBottom: '1px solid #f1f5f9',
              background: '#fff'
            }}
          >
            <Space wrap>
              <div style={{ position: 'relative', width: 340 }}>
                <TransliterateInput
                  placeholder="Search (English / Gujarati)..."
                  value={listSearch}
                  onChange={(val) => setListSearch(val, { replace: true })}
                  style={{
                    height: 32,
                    fontSize: 14,
                    borderRadius: 6,
                    padding: listSearch ? '4px 28px 4px 12px' : '4px 12px'
                  }}
                />
                {listSearch && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setListSearch('', { replace: true })}
                    style={{
                      position: 'absolute',
                      right: 8,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      border: 'none',
                      background: 'transparent',
                      color: '#94a3b8',
                      cursor: 'pointer',
                      padding: 2,
                      display: 'flex',
                      alignItems: 'center',
                      zIndex: 2
                    }}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <Select
                value={listTypeFilter}
                onChange={(val) => setListFilter('type', val || 'ALL')}
                style={{ width: 190 }}
                options={[
                  { value: 'ALL', label: 'All Types' },
                  { value: 'DECEASED', label: 'Deceased (અવસાન પામેલ)' },
                  { value: 'ALIVE', label: 'Alive (હયાતી)' }
                ]}
              />
            </Space>
            <Button
              icon={<RefreshCw size={14} />}
              onClick={fetchSavedPedhinamus}
              loading={listLoading}
            >
              Refresh
            </Button>
          </div>

          <Table
            className="modern-dashboard-table form-builder-list-table"
            columns={columns}
            dataSource={filteredList}
            rowKey="id"
            loading={listLoading}
            scroll={{ x: true, y: 'calc(100vh - 320px)' }}
            pagination={getPaginationProps({ showSizeChanger: false })}
            locale={{ emptyText: 'No saved Pedhinamu documents yet. Click "Add New Pedhinamu" to start.' }}
          />
        </Card>
      </div>
    );
  }

  return (
    <PedhinamuInputModeContext.Provider value={fontMode}>
      <div className="pedhinamu-builder-container">
        {/* Top Header & Actions Bar */}
        <div className="pedhinamu-header-toolbar">
          <div className="pedhinamu-header-left">
            <Button
              icon={<ArrowLeft size={14} />}
              onClick={handleBackToList}
            >

            </Button>
            {/* Collapsible Sidebar Toggle */}
            <Tooltip title={isSidebarCollapsed ? "Expand Editor Panel" : "Collapse Editor Panel (Full Width Canvas)"}>
              <button
                type="button"
                className={`btn-sidebar-toggle ${isSidebarCollapsed ? 'active' : ''}`}
                onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              >
                {isSidebarCollapsed ? <PanelLeft size={16} /> : <PanelLeftClose size={16} />}
              </button>
            </Tooltip>

            <div className="pedhinamu-header-title-group">
              <div
                className="pedhinamu-header-icon-badge"
                style={{
                  background: currentAccentColor ? `${currentAccentColor}14` : 'rgba(79, 70, 229, 0.08)',
                  borderColor: currentAccentColor ? `${currentAccentColor}30` : 'rgba(79, 70, 229, 0.18)',
                  color: currentAccentColor || '#4f46e5'
                }}
              >
                <FileCheck size={18} />
              </div>
              <span className="pedhinamu-header-title-text">
                પેઢીનામું
              </span>
            </div>

            <div className="pedhinamu-header-divider" />

            {/* Pedhinamu Type Mode Switcher: Alive / Hayati vs Deceased / Avsan */}
            <div className="pedhinamu-mode-selector-wrapper">
              <span className="mode-selector-label">પ્રકાર:</span>
              <Select
                size="small"
                value={data.pedhinamuType === 'ALIVE' ? 'ALIVE' : 'DECEASED'}
                onChange={handleTypeChange}
                style={{ width: 205 }}
                popupMatchSelectWidth={false}
                options={[
                  {
                    value: 'DECEASED',
                    label: (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 600, fontSize: 12, color: '#b91c1c' }}>
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            backgroundColor: '#ef4444',
                            boxShadow: '0 0 0 2px rgba(239, 68, 68, 0.2)',
                            flexShrink: 0
                          }}
                        />
                        <span>અવસાન પામેલ (Deceased)</span>
                      </span>
                    )
                  },
                  {
                    value: 'ALIVE',
                    label: (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 600, fontSize: 12, color: '#047857' }}>
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            backgroundColor: '#10b981',
                            boxShadow: '0 0 0 2px rgba(16, 185, 129, 0.25)',
                            flexShrink: 0
                          }}
                        />
                        <span>હયાતી (Alive)</span>
                      </span>
                    )
                  }
                ]}
              />
            </div>
          </div>

          <div className="pedhinamu-header-right">
            {/* Input Language Selector — single dropdown without label */}
            <Select
              size="small"
              value={fontMode}
              className="input-lang-select"
              style={{ width: 115 }}
              options={[
                { value: 'ghanshyam', label: 'Ghanshyam' },
                { value: 'unicode', label: 'Unicode' }
              ]}
              onChange={setFontMode}
            />

            <Tooltip title="View saved drafts in database">
              <Button
                className="btn-saved-drafts"
                icon={<FolderOpen size={14} />}
                onClick={() => setDraftsModalVisible(true)}
              >
                <span className="btn-label">Saved Documents</span>
              </Button>
            </Tooltip>

            {/* Save Button */}
            <Tooltip title="Save to Database (Ctrl+S / Cmd+S)">
              <Button
                type="default"
                className="btn-save-draft"
                icon={<Save size={14} style={{ color: '#4f46e5' }} />}
                loading={isSaving}
                onClick={handleSaveClick}
              >
                <span className="btn-label">Save</span>
              </Button>
            </Tooltip>

            <Space.Compact className="btn-download-group">
              <Button
                type="primary"
                className="btn-download-pdf"
                icon={<Download size={14} />}
                loading={isExporting}
                onClick={handleDownloadAllZip}
                style={{ backgroundColor: currentAccentColor || '#4f46e5' }}
              >
                Download All (ZIP)
              </Button>

              <Dropdown
                menu={{
                  items: [
                    {
                      key: 'download-all-zip',
                      icon: <Download size={14} style={{ color: '#4f46e5' }} />,
                      label: 'Download All (ZIP) - ત્રણેય ડોક્યુમેન્ટ્સ',
                      onClick: handleDownloadAllZip
                    },
                    {
                      type: 'divider'
                    },
                    {
                      key: 'download-pdf',
                      icon: <FileCheck size={14} style={{ color: '#ef4444' }} />,
                      label: 'Download Pedhinamu (PDF)',
                      onClick: handleDownloadPDF
                    },
                    {
                      key: 'download-svg',
                      icon: <Download size={14} style={{ color: '#0284c7' }} />,
                      label: 'Download Pedhinamu (SVG)',
                      onClick: handleDownloadSVG
                    },
                    {
                      type: 'divider'
                    },
                    {
                      key: 'download-self-decl',
                      icon: <FileCheck size={14} style={{ color: '#8b5cf6' }} />,
                      label: 'Download સ્વ-ઘોષણા (PDF)',
                      onClick: handleDownloadSelfDeclarationPDF
                    },
                    {
                      key: 'download-application',
                      icon: <FileCheck size={14} style={{ color: '#10b981' }} />,
                      label: 'Download અરજી / Application (PDF)',
                      onClick: handleDownloadApplicationPDF
                    }
                  ]
                }}
                placement="bottomRight"
              >
                <Button
                  type="primary"
                  className="btn-download-arrow"
                  icon={<ChevronDown size={14} />}
                  style={{ backgroundColor: currentAccentColor || '#4f46e5' }}
                />
              </Dropdown>
            </Space.Compact>

            {/* More Actions Menu */}
            <Dropdown
              menu={{
                items: [
                  {
                    key: 'auto-arrange',
                    icon: <RefreshCw size={14} style={{ color: '#4f46e5' }} />,
                    label: 'Auto-Arrange Tree',
                    onClick: handleAutoArrange
                  },
                  {
                    type: 'divider'
                  },
                  {
                    key: 'reset',
                    icon: <Trash2 size={14} />,
                    label: 'Reset Form to Blank',
                    danger: true,
                    onClick: handleReset
                  }
                ]
              }}
              trigger={['click']}
              placement="bottomRight"
            >
              <Tooltip title="More Options">
                <Button
                  className="btn-more-options"
                  icon={<MoreVertical size={16} />}
                />
              </Tooltip>
            </Dropdown>
          </div>
        </div>

        {/* Main Workspace (Split View) */}
        <div className="pedhinamu-main-workspace">
          {/* Left Side: Form Editor (Smooth Collapsible) */}
          <div className={`pedhinamu-editor-pane ${isSidebarCollapsed ? 'collapsed' : ''}`}>
            <PedhinamuForm
              data={data}
              onChange={setData}
              onAutoArrangeTree={handleAutoArrange}
              selectedNodeId={selectedNodeId}
              onSelectNode={handleSelectNode}
            />
          </div>

          {/* Right Side: Live Canvas Preview Viewport */}
          <div className="pedhinamu-preview-pane" ref={previewPaneRef}>
            {/* Floating trigger to restore editor when collapsed */}
            {isSidebarCollapsed && (
              <button
                type="button"
                className="pedhinamu-floating-expand-btn"
                onClick={() => setIsSidebarCollapsed(false)}
              >
                <PanelLeft size={15} />
                <span>Expand Editor</span>
              </button>
            )}

            {/* Modern Floating Glassmorphism Control Dock */}
            <div className="pedhinamu-floating-control-dock">
              {/* Document View Switcher */}
              <div className="dock-pill-switcher doc-type-switcher">
                <button
                  type="button"
                  className={`dock-pill-btn ${selectedDocumentView === 'pedhinamu' ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedDocumentView('pedhinamu');
                    setTimeout(() => handleFitToScreen(), 50);
                  }}
                >
                  પેઢીનામું
                </button>
                <button
                  type="button"
                  className={`dock-pill-btn swa-ghoshna-btn ${selectedDocumentView === 'declaration' ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedDocumentView('declaration');
                    setTimeout(() => handleFitToScreen(), 50);
                  }}
                >
                  સ્વ-ઘોષણા
                </button>
                <button
                  type="button"
                  className={`dock-pill-btn ${selectedDocumentView === 'application' ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedDocumentView('application');
                    setTimeout(() => handleFitToScreen(), 50);
                  }}
                >
                  અરજી
                </button>
              </div>

              <div className="dock-divider" />

              {/* Pedhinamu-Specific Page Switcher */}
              {selectedDocumentView === 'pedhinamu' && (
                <>
                  <div className="dock-pill-switcher">
                    <button
                      type="button"
                      className={`dock-pill-btn ${activePage === 'all' ? 'active' : ''}`}
                      onClick={() => setActivePage('all')}
                    >
                      All (2 Pages)
                    </button>
                    <button
                      type="button"
                      className={`dock-pill-btn ${activePage === '1' ? 'active' : ''}`}
                      onClick={() => setActivePage('1')}
                    >
                      Page 1 (Tree)
                    </button>
                    <button
                      type="button"
                      className={`dock-pill-btn ${activePage === '2' ? 'active' : ''}`}
                      onClick={() => setActivePage('2')}
                    >
                      Page 2 (Panch)
                    </button>
                  </div>

                  <div className="dock-divider" />
                </>
              )}

              {/* Zoom Controls */}
              <div className="dock-group">
                <button
                  type="button"
                  className="dock-zoom-btn"
                  onClick={() => setZoom((z) => Math.max(0.35, Number((z - 0.1).toFixed(2))))}
                >
                  <ZoomOut size={14} />
                </button>

                <span
                  className="dock-zoom-badge"
                  onClick={handleFitToScreen}
                >
                  {Math.round(zoom * 100)}%
                </span>

                <button
                  type="button"
                  className="dock-zoom-btn"
                  onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.1).toFixed(2))))}
                >
                  <ZoomIn size={14} />
                </button>

                <button
                  type="button"
                  className="dock-fit-btn"
                  onClick={handleFitToScreen}
                >
                  Fit
                </button>
              </div>

              {selectedDocumentView === 'pedhinamu' && (
                <>
                  <div className="dock-divider" />
                  <Tooltip title="Auto-Arrange Tree Nodes">
                    <button
                      type="button"
                      className="dock-zoom-btn auto-btn"
                      onClick={handleAutoArrange}
                    >
                      <RefreshCw size={13} />
                    </button>
                  </Tooltip>
                </>
              )}
            </div>

            {/* Scrollable Viewport */}
            <div className="pedhinamu-preview-viewport" ref={viewportRef}>
              <div className="pedhinamu-scroll-track">
                {selectedDocumentView === 'pedhinamu' ? (
                  <div
                    className="pedhinamu-zoom-outer"
                    style={{
                      width: `${Math.round(1344 * zoom)}px`,
                      minWidth: `${Math.round(1344 * zoom)}px`,
                      height: `${Math.round((activePage === 'all' ? 1632 : 816) * zoom)}px`,
                      minHeight: `${Math.round((activePage === 'all' ? 1632 : 816) * zoom)}px`,
                      position: 'relative',
                      flexShrink: 0
                    }}
                  >
                    <div
                      className="pedhinamu-preview-sheet-wrapper"
                      style={{
                        width: '1008pt',
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                        position: 'absolute',
                        top: 0,
                        left: 0
                      }}
                    >
                      <div ref={printDocRef}>
                        <PedhinamuPrintDocument
                          data={data}
                          onNodeMove={handleNodeMove}
                          onNodeResize={handleNodeResize}
                          onNodeFontSizeChange={handleNodeFontSizeChange}
                          interactive={true}
                          scale={zoom}
                          fontMode="ghanshyam"
                          activePage={activePage}
                          selectedNodeId={selectedNodeId}
                          selectedNodeIds={selectedNodeIds}
                          onSelectNode={handleSelectNode}
                        />
                      </div>
                    </div>
                  </div>
                ) : selectedDocumentView === 'declaration' ? (
                  <div
                    className="pedhinamu-zoom-outer"
                    style={{
                      width: `${Math.round(794 * zoom)}px`,
                      minWidth: `${Math.round(794 * zoom)}px`,
                      height: `${Math.round(1123 * zoom)}px`,
                      minHeight: `${Math.round(1123 * zoom)}px`,
                      position: 'relative',
                      flexShrink: 0,
                      margin: '0 auto'
                    }}
                  >
                    <div
                      style={{
                        width: '794px',
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                        position: 'absolute',
                        top: 0,
                        left: 0
                      }}
                    >
                      <SelfDeclarationDocument data={data} scale={1} fontMode="ghanshyam" />
                    </div>
                  </div>
                ) : (
                  <div
                    className="pedhinamu-zoom-outer"
                    style={{
                      width: `${Math.round(794 * zoom)}px`,
                      minWidth: `${Math.round(794 * zoom)}px`,
                      height: `${Math.round(1123 * zoom)}px`,
                      minHeight: `${Math.round(1123 * zoom)}px`,
                      position: 'relative',
                      flexShrink: 0,
                      margin: '0 auto'
                    }}
                  >
                    <div
                      style={{
                        width: '794px',
                        transform: `scale(${zoom})`,
                        transformOrigin: 'top left',
                        position: 'absolute',
                        top: 0,
                        left: 0
                      }}
                    >
                      <ApplicationDocument data={data} scale={1} fontMode="ghanshyam" />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Dedicated Clean Vector Print Container (rendered ONLY during @media print) */}
        <div className="pedhinamu-dedicated-print-container" aria-hidden="true">
          <PedhinamuPrintDocument
            data={data}
            activePage="all"
            interactive={false}
            scale={1}
            fontMode="ghanshyam"
          />
        </div>

        {/* Offscreen unscaled export containers dedicated for razor-sharp 2-page PDF generation */}
        <div
          className="pedhinamu-export-container"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '1008pt',
            height: '612pt',
            overflow: 'hidden',
            zIndex: -9999,
            pointerEvents: 'none',
            opacity: 1,
            backgroundColor: '#ffffff'
          }}
          aria-hidden="true"
        >
          <div ref={exportPage1Ref} style={{ width: '1008pt', height: '612pt' }}>
            <PedhinamuPrintDocument
              data={data}
              activePage="1"
              interactive={false}
              scale={1}
              fontMode="ghanshyam"
            />
          </div>
        </div>

        <div
          className="pedhinamu-export-container"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            width: '1008pt',
            height: '612pt',
            overflow: 'hidden',
            zIndex: -9999,
            pointerEvents: 'none',
            opacity: 1,
            backgroundColor: '#ffffff'
          }}
          aria-hidden="true"
        >
          <div ref={exportPage2Ref} style={{ width: '1008pt', height: '612pt' }}>
            <PedhinamuPrintDocument
              data={data}
              activePage="2"
              interactive={false}
              scale={1}
              fontMode="ghanshyam"
            />
          </div>
        </div>

        {/* Offscreen unscaled export containers for Self-Declaration and Application */}
        <div
          className="pedhinamu-export-container"
          style={{
            position: 'fixed',
            top: 0,
            left: '-10000px',
            width: '794px',
            minHeight: '1123px',
            overflow: 'visible',
            zIndex: -1,
            pointerEvents: 'none',
            opacity: 1,
            backgroundColor: '#ffffff'
          }}
          aria-hidden="true"
        >
          <SelfDeclarationDocument
            ref={exportSelfDeclarationRef}
            data={data}
            scale={1}
            fontMode="ghanshyam"
          />
        </div>

        <div
          className="pedhinamu-export-container"
          style={{
            position: 'fixed',
            top: 0,
            left: '-10000px',
            width: '794px',
            minHeight: '1123px',
            overflow: 'visible',
            zIndex: -1,
            pointerEvents: 'none',
            opacity: 1,
            backgroundColor: '#ffffff'
          }}
          aria-hidden="true"
        >
          <ApplicationDocument
            ref={exportApplicationRef}
            data={data}
            scale={1}
            fontMode="ghanshyam"
          />
        </div>

        {/* Save to Database Modal */}
        <SavePedhinamuModal
          visible={saveModalVisible}
          onClose={() => setSaveModalVisible(false)}
          onSave={executeSaveDraft}
          currentData={data}
          currentDraftTitle={draftTitle}
          currentDraftId={draftId}
          isSaving={isSaving}
        />

        {/* Saved Drafts Modal */}
        <SavedDraftsModal
          visible={draftsModalVisible}
          onClose={() => setDraftsModalVisible(false)}
          onLoadDraft={handleLoadDraft}
          currentData={data}
          currentDraftId={draftId}
        />
      </div>
    </PedhinamuInputModeContext.Provider>
  );
}
