import { initializeFrontendRendererDiagnostics } from './frontend-renderer-diagnostics.js';
import { createPrinterMapPage } from './printer-map.js';
import { bindFilamentColourPopup } from './filament-colour-popup.js';
import { initControllerUpdates } from './controller-updates.js';
import { printerArtworkKey, printerIsPrinting, printerMapTiles } from './printer-map-status.js';
import { dashboardPrinterNeedsAttention, dashboardTrend, FLEET_HISTORY_INTERVAL } from './dashboard-fleet-history.js';
import { productionQueueSearch, productionQueueSnapshot, productionQueueViews } from './production-queue.js';
import {
  LIBRARY_PAGE_SIZE,libraryMaterials,libraryPrintSeconds,libraryWeightGrams,
  libraryTimeLabel,libraryWeightLabel,librarySortAndFilter,libraryPage,libraryPrinterFilterOptions
} from './library-utils.js';

const refreshFrontendRendererStatus = initializeFrontendRendererDiagnostics();
document.querySelector('#frontendRendererRefreshBtn')?.addEventListener('click', refreshFrontendRendererStatus);

const fleetEl = document.querySelector('#fleet');
const fleetViewport = document.querySelector('#fleetViewport');
const fleetTableHeader = document.querySelector('#fleetTableHeader');
const summaryEl = document.querySelector('#summary');
const emptyEl = document.querySelector('#empty');
const fleetFilterEmptyEl = document.querySelector('#fleetFilterEmpty');
const dashboardGroupFilterBar = document.querySelector('#dashboardGroupFilterBar');
const dashboardGroupFilter = document.querySelector('#dashboardGroupFilter');
const dashboardViewToggle = document.querySelector('#dashboardViewToggle');
const addDialog = document.querySelector('#addPrinterDialog');
const addForm = document.querySelector('#addPrinterForm');
const printerDialog = document.querySelector('#printerDialog');
const printerDetail = document.querySelector('#printerDetail');
const printerDetailTabByPrinter = new Map();
const formError = document.querySelector('#formError');
const scanNetworkBtn = document.querySelector('#scanNetworkBtn');
const discoveryStatus = document.querySelector('#discoveryStatus');
const discoveryResults = document.querySelector('#discoveryResults');
const virtualPrinterStatus = document.querySelector('#virtualPrinterStatus');
const virtualPrinterResults = document.querySelector('#virtualPrinterResults');
const refreshVirtualPrintersBtn = document.querySelector('#refreshVirtualPrintersBtn');
const openSimulatorBtn = document.querySelector('#openSimulatorBtn');
const liveIndicator = document.querySelector('#liveIndicator');
const controllerVersionEl = document.querySelector('#controllerVersion');
const controllerEditionEl = document.querySelector('#controllerEdition');
const licenseNoticeEl = document.querySelector('#licenseNotice');
const licenseBtn = document.querySelector('#licenseBtn');
const licenseDialog = document.querySelector('#licenseDialog');
const licenseDetails = document.querySelector('#licenseDetails');
const licenseInstallForm = document.querySelector('#licenseInstallForm');
const licenseFileInput = document.querySelector('#licenseFileInput');
const licenseInstallStatus = document.querySelector('#licenseInstallStatus');
const licenseInstallError = document.querySelector('#licenseInstallError');
const diagnosticsBtn = document.querySelector('#diagnosticsBtn');
const diagnosticsDialog = document.querySelector('#diagnosticsDialog');
const diagnosticsStatus = document.querySelector('#diagnosticsStatus');
const diagnosticsBundleBtn = document.querySelector('#diagnosticsBundleBtn');
const diagnosticsLevel = document.querySelector('#diagnosticsLevel');
const diagnosticsSearch = document.querySelector('#diagnosticsSearch');
const diagnosticsRefreshBtn = document.querySelector('#diagnosticsRefreshBtn');
const diagnosticsError = document.querySelector('#diagnosticsError');
const diagnosticsLog = document.querySelector('#diagnosticsLog');
const printerGroupsBtn = document.querySelector('#printerGroupsBtn');
const printerGroupsDialog = document.querySelector('#printerGroupsDialog');
const printerGroupForm = document.querySelector('#printerGroupForm');
const printerGroupId = document.querySelector('#printerGroupId');
const printerGroupName = document.querySelector('#printerGroupName');
const printerGroupMembers = document.querySelector('#printerGroupMembers');
const printerGroupError = document.querySelector('#printerGroupError');
const printerGroupCancelEdit = document.querySelector('#printerGroupCancelEdit');
const printerGroupSubmit = document.querySelector('#printerGroupSubmit');
const printerGroupFormTitle = document.querySelector('#printerGroupFormTitle');
const printerGroupsStatus = document.querySelector('#printerGroupsStatus');
const printerGroupsList = document.querySelector('#printerGroupsList');
const printerGroupsCreatePanel = document.querySelector('#printerGroupsCreatePanel');
const printerGroupsExistingPanel = document.querySelector('#printerGroupsExistingPanel');
const printerGroupEditWorkspace = document.querySelector('#printerGroupEditWorkspace');
const printerGroupsTabs = Array.from(document.querySelectorAll('[data-printer-groups-tab]'));
let printerGroupsActiveTab = 'create';

// With Preact disabled the original form is moved between tab panels for edit.
// The Preact build instead owns both drafts and both tab panels outright.
function showLegacyPrinterGroupsTab(next) {
  if (window.__PFC_PREACT_PRINTER_GROUPS__ || !['create','groups'].includes(next)) return;
  printerGroupsActiveTab = next;
  printerGroupsTabs.forEach((button) => {
    const active = button.dataset.printerGroupsTab === next;
    button.classList.toggle('active',active);
    button.setAttribute('aria-selected',String(active));
    button.tabIndex = active ? 0 : -1;
  });
  if (printerGroupsCreatePanel) printerGroupsCreatePanel.hidden = next !== 'create';
  if (printerGroupsExistingPanel) printerGroupsExistingPanel.hidden = next !== 'groups';
  const editing = Boolean(printerGroupId?.value);
  if (printerGroupForm) {
    if (next === 'groups' && editing) printerGroupEditWorkspace?.append(printerGroupForm);
    else printerGroupsCreatePanel?.append(printerGroupForm);
  }
  printerGroupEditWorkspace?.classList.toggle('hidden',next !== 'groups' || !editing);
}
printerGroupsTabs.forEach((button) => button.addEventListener('click', () => {
  if (window.__PFC_PREACT_PRINTER_GROUPS__) return;
  const next = button.dataset.printerGroupsTab;
  if (next === 'create' && printerGroupId?.value) resetPrinterGroupForm();
  showLegacyPrinterGroupsTab(next);
}));
document.querySelector('.printer-groups-tabs')?.addEventListener('keydown', (event) => {
  if (window.__PFC_PREACT_PRINTER_GROUPS__ || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
  event.preventDefault();
  const next = event.key === 'Home' ? 'create' : event.key === 'End' ? 'groups'
    : printerGroupsActiveTab === 'create' ? 'groups' : 'create';
  if (next === 'create' && printerGroupId?.value) resetPrinterGroupForm();
  showLegacyPrinterGroupsTab(next);
  document.querySelector(next === 'create' ? '#printerGroupsTabCreate' : '#printerGroupsTabExisting')?.focus();
});
const backupRecoveryBtn = document.querySelector('#backupRecoveryBtn');
const backupRecoveryDialog = document.querySelector('#backupRecoveryDialog');
const backupStatusGrid = document.querySelector('#backupStatusGrid');
const backupTabs = Array.from(document.querySelectorAll('[data-backup-tab]'));
const backupTabPanels = Array.from(document.querySelectorAll('[data-backup-panel]'));
const backupCreateBtn = document.querySelector('#backupCreateBtn');
const backupActionStatus = document.querySelector('#backupActionStatus');
const backupError = document.querySelector('#backupError');
const googleDriveAdvancedConfig = document.querySelector('#googleDriveAdvancedConfig');
const googleDriveClientId = document.querySelector('#googleDriveClientId');
const googleDriveClientSecret = document.querySelector('#googleDriveClientSecret');
const googleDriveSaveConfigBtn = document.querySelector('#googleDriveSaveConfigBtn');
const googleDriveUseDefaultConfigBtn = document.querySelector('#googleDriveUseDefaultConfigBtn');
const googleDriveStatus = document.querySelector('#googleDriveStatus');
const googleDriveAuth = document.querySelector('#googleDriveAuth');
const googleDriveVerificationLink = document.querySelector('#googleDriveVerificationLink');
const googleDriveUserCode = document.querySelector('#googleDriveUserCode');
const googleDriveConnectBtn = document.querySelector('#googleDriveConnectBtn');
const googleDriveCheckAuthBtn = document.querySelector('#googleDriveCheckAuthBtn');
const googleDriveTestBtn = document.querySelector('#googleDriveTestBtn');
const googleDriveDisconnectBtn = document.querySelector('#googleDriveDisconnectBtn');
const googleDriveBackupBtn = document.querySelector('#googleDriveBackupBtn');
const googleDriveError = document.querySelector('#googleDriveError');
const oneDriveAdvancedConfig = document.querySelector('#oneDriveAdvancedConfig');
const oneDriveClientId = document.querySelector('#oneDriveClientId');
const oneDriveSaveConfigBtn = document.querySelector('#oneDriveSaveConfigBtn');
const oneDriveUseDefaultConfigBtn = document.querySelector('#oneDriveUseDefaultConfigBtn');
const oneDriveStatus = document.querySelector('#oneDriveStatus');
const oneDriveAuth = document.querySelector('#oneDriveAuth');
const oneDriveVerificationLink = document.querySelector('#oneDriveVerificationLink');
const oneDriveUserCode = document.querySelector('#oneDriveUserCode');
const oneDriveConnectBtn = document.querySelector('#oneDriveConnectBtn');
const oneDriveCheckAuthBtn = document.querySelector('#oneDriveCheckAuthBtn');
const oneDriveTestBtn = document.querySelector('#oneDriveTestBtn');
const oneDriveDisconnectBtn = document.querySelector('#oneDriveDisconnectBtn');
const oneDriveBackupBtn = document.querySelector('#oneDriveBackupBtn');
const oneDriveError = document.querySelector('#oneDriveError');
const s3AdvancedConfig = document.querySelector('#s3AdvancedConfig');
const s3Endpoint = document.querySelector('#s3Endpoint');
const s3Bucket = document.querySelector('#s3Bucket');
const s3Region = document.querySelector('#s3Region');
const s3Prefix = document.querySelector('#s3Prefix');
const s3AccessKeyId = document.querySelector('#s3AccessKeyId');
const s3SecretAccessKey = document.querySelector('#s3SecretAccessKey');
const s3AddressingStyle = document.querySelector('#s3AddressingStyle');
const s3AllowInsecureHttp = document.querySelector('#s3AllowInsecureHttp');
const s3SaveConfigBtn = document.querySelector('#s3SaveConfigBtn');
const s3TestBtn = document.querySelector('#s3TestBtn');
const s3ClearConfigBtn = document.querySelector('#s3ClearConfigBtn');
const s3BackupBtn = document.querySelector('#s3BackupBtn');
const s3Status = document.querySelector('#s3Status');
const s3Error = document.querySelector('#s3Error');
const backupScheduleEnabled = document.querySelector('#backupScheduleEnabled');
const backupScheduleDestinationType = document.querySelector('#backupScheduleDestinationType');
const backupScheduleLocalDestinationField = document.querySelector('#backupScheduleLocalDestinationField');
const backupScheduleDestination = document.querySelector('#backupScheduleDestination');
const backupScheduleFrequency = document.querySelector('#backupScheduleFrequency');
const backupScheduleTime = document.querySelector('#backupScheduleTime');
const backupScheduleWeekdayField = document.querySelector('#backupScheduleWeekdayField');
const backupScheduleWeekday = document.querySelector('#backupScheduleWeekday');
const backupScheduleRetention = document.querySelector('#backupScheduleRetention');
const backupTestDestinationBtn = document.querySelector('#backupTestDestinationBtn');
const backupSaveScheduleBtn = document.querySelector('#backupSaveScheduleBtn');
const backupScheduleStatus = document.querySelector('#backupScheduleStatus');
const backupScheduleError = document.querySelector('#backupScheduleError');
const restoreSourceSelect = document.querySelector('#restoreSourceSelect');
const restoreLocalSource = document.querySelector('#restoreLocalSource');
const restoreCloudSource = document.querySelector('#restoreCloudSource');
const restoreCloudBackupSelect = document.querySelector('#restoreCloudBackupSelect');
const restoreCloudRefreshBtn = document.querySelector('#restoreCloudRefreshBtn');
const restoreCloudStatus = document.querySelector('#restoreCloudStatus');
const restoreBackupFileInput = document.querySelector('#restoreBackupFileInput');
const restoreInspectBtn = document.querySelector('#restoreInspectBtn');
const restoreStageBtn = document.querySelector('#restoreStageBtn');
const restoreCancelStageBtn = document.querySelector('#restoreCancelStageBtn');
const restoreInspectStatus = document.querySelector('#restoreInspectStatus');
const restoreInspectError = document.querySelector('#restoreInspectError');
const restoreInspectionSummary = document.querySelector('#restoreInspectionSummary');
const farmOperationsToggle = document.querySelector('#farmOperationsToggle');
const batchToolbar = document.querySelector('#batchToolbar');
const batchSelectedCount = document.querySelector('#batchSelectedCount');
const batchResult = document.querySelector('#batchResult');
const batchActionDialog = document.querySelector('#batchActionDialog');
const batchActionForm = document.querySelector('#batchActionForm');
const batchActionTitle = document.querySelector('#batchActionTitle');
const batchActionSubtitle = document.querySelector('#batchActionSubtitle');
const batchActionFields = document.querySelector('#batchActionFields');
const batchActionError = document.querySelector('#batchActionError');
const adapterTypeSelect = document.querySelector('#adapterTypeSelect');
const adapterFields = document.querySelector('#adapterFields');
const libraryBtn = document.querySelector('#libraryBtn');
const libraryButtonCount = document.querySelector('#libraryButtonCount');
const libraryDialog = document.querySelector('#libraryDialog');
const librarySummary = document.querySelector('#librarySummary');
const librarySearchInput = document.querySelector('#librarySearchInput');
const libraryUploadBtn = document.querySelector('#libraryUploadBtn');
const libraryQueueSelectedBtn = document.querySelector('#libraryQueueSelectedBtn');
const libraryEditSelectedBtn = document.querySelector('#libraryEditSelectedBtn');
const libraryDeleteSelectedBtn = document.querySelector('#libraryDeleteSelectedBtn');
const libraryFavouriteSelectedBtn = document.querySelector('#libraryFavouriteSelectedBtn');
const libraryUploaderFilter = document.querySelector('#libraryUploaderFilter');
const libraryPrinterFilter = document.querySelector('#libraryPrinterFilter');
const libraryMaterialFilter = document.querySelector('#libraryMaterialFilter');
const libraryTagFilter = document.querySelector('#libraryTagFilter');
const libraryCategoryFilter = document.querySelector('#libraryCategoryFilter');
const libraryCostFilter = document.querySelector('#libraryCostFilter');
const libraryReadinessFilter = document.querySelector('#libraryReadinessFilter');
const libraryFavouritesFilter = document.querySelector('#libraryFavouritesFilter');
const libraryClearFiltersBtn = document.querySelector('#libraryClearFiltersBtn');
const librarySortSelect = document.querySelector('#librarySortSelect');
const libraryEstimateQuantity = document.querySelector('#libraryEstimateQuantity');
const librarySortDirectionBtn = document.querySelector('#librarySortDirectionBtn');
const libraryResultCount = document.querySelector('#libraryResultCount');
const librarySelectionStatus = document.querySelector('#librarySelectionStatus');
const libraryTableHead = document.querySelector('#libraryTableHead');
const libraryStatus = document.querySelector('#libraryStatus');
const libraryError = document.querySelector('#libraryError');
const libraryList = document.querySelector('#libraryList');
const libraryPreviewDialog = document.querySelector('#libraryPreviewDialog');
const libraryPreviewFileName = document.querySelector('#libraryPreviewFileName');
const libraryPreviewImage = document.querySelector('#libraryPreviewImage');
const libraryAddDialog = document.querySelector('#libraryAddDialog');
const libraryAddForm = document.querySelector('#libraryAddForm');
const libraryFileInput = document.querySelector('#libraryFileInput');
const libraryPrinterTargetInput = document.querySelector('#libraryPrinterTargetInput');
const libraryDescriptionInput = document.querySelector('#libraryDescriptionInput');
const libraryAddCategory = document.querySelector('#libraryAddCategory');
const libraryAddTags = document.querySelector('#libraryAddTags');
const libraryAddSundries = document.querySelector('#libraryAddSundries');
const libraryAddLotsPerPrint = document.querySelector('#libraryAddLotsPerPrint');
const libraryAddStatus = document.querySelector('#libraryAddStatus');
const libraryAddError = document.querySelector('#libraryAddError');
const libraryMetadataDialog = document.querySelector('#libraryMetadataDialog');
const libraryMetadataForm = document.querySelector('#libraryMetadataForm');
const libraryMetadataFileName = document.querySelector('#libraryMetadataFileName');
const libraryMetadataPrinterTarget = document.querySelector('#libraryMetadataPrinterTarget');
const libraryMetadataDescription = document.querySelector('#libraryMetadataDescription');
const libraryMetadataTags = document.querySelector('#libraryMetadataTags');
const libraryMetadataCategory = document.querySelector('#libraryMetadataCategory');
const libraryMetadataSundries = document.querySelector('#libraryMetadataSundries');
const libraryMetadataCostCurrency = document.querySelector('#libraryMetadataCostCurrency');
const libraryMetadataLotsPerPrint = document.querySelector('#libraryMetadataLotsPerPrint');
const libraryMetadataFavourite = document.querySelector('#libraryMetadataFavourite');
const libraryFilamentAssignments = document.querySelector('#libraryFilamentAssignments');
const libraryMetadataError = document.querySelector('#libraryMetadataError');
const queueBtn = document.querySelector('#queueBtn');
const queueButtonCount = document.querySelector('#queueButtonCount');

/* Keep sidebar badges the same width, while preserving the exact value when
   the count exceeds the three digits that fit the fixed-width pill. */
function updateSidebarCountBadge(badge, value, description) {
  if (!badge) return;
  const count = Math.max(0, Math.trunc(Number(value) || 0));
  badge.textContent = count > 999 ? '999+' : String(count);
  badge.classList.toggle('hidden', count === 0);
  badge.title = count > 999 ? `${count} ${description}` : '';
}
const queueDialog = document.querySelector('#queueDialog');
const dashboardProductionQueue = document.querySelector('#dashboardProductionQueue');
const queueSummary = document.querySelector('#queueSummary');
const queueActiveList = document.querySelector('#queueActiveList');
const queueHistoryList = document.querySelector('#queueHistoryList');
const clearQueueHistoryBtn = document.querySelector('#clearQueueHistoryBtn');
const queueAddFileBtn = document.querySelector('#queueAddFileBtn');
const queueAddDialog = document.querySelector('#queueAddDialog');
const queueAddForm = document.querySelector('#queueAddForm');
const queueAddFileInput = document.querySelector('#queueAddFileInput');
const queueAddFileField = document.querySelector('#queueAddFileField');
const queueAddPrinterTargetField = document.querySelector('#queueAddPrinterTargetField');
const queueAddPrinterTargetHelp = document.querySelector('#queueAddPrinterTargetHelp');
const queueAddPrinterTargetInput = document.querySelector('#queueAddPrinterTargetInput');
const queueAddDescriptionField = document.querySelector('#queueAddDescriptionField');
const queueAddDescriptionInput = document.querySelector('#queueAddDescriptionInput');
const queueAddGroup = document.querySelector('#queueAddGroup');
const queueAddSelectedFile = document.querySelector('#queueAddSelectedFile');
const queueAddStatus = document.querySelector('#queueAddStatus');
const queueAddError = document.querySelector('#queueAddError');
const alertsBtn = document.querySelector('#alertsBtn');
const alertsButtonCount = document.querySelector('#alertsButtonCount');
const maintenanceAlertBtn = document.querySelector('#maintenanceAlertBtn');
const maintenanceAlertCount = document.querySelector('#maintenanceAlertCount');
const themeToggle = document.querySelector('#themeToggle');
const themeColorMeta = document.querySelector('#themeColorMeta');
const sidebarToggle = document.querySelector('#sidebarToggle');
const sidebarEl = document.querySelector('#controllerSidebar');
const sidebarBackdrop = document.querySelector('#sidebarBackdrop');
const mobileSidebarQuery = window.matchMedia('(max-width: 760px)');
const dashboardHomeBtn = document.querySelector('[data-dashboard-home]');
const controllerRoutes = {
  '/': { title:'Dashboard', subtitle:'Monitor and manage your print farm' },
  '/printer-map': { button:'printerMapBtn', dialog:'printerMapPage', title:'Printer map', subtitle:'View printers by room' },
  '/queue': { button:'queueBtn', dialog:'queueDialog', title:'Queue & history', subtitle:'Manage queued, active and completed print jobs' },
  '/library': { button:'libraryBtn', dialog:'libraryDialog', title:'Print library', subtitle:'Manage files available to your print farm' },
  '/maintenance': { button:'maintenanceBtn', dialog:'maintenanceDialog', title:'Maintenance', topbarTitle:'Farm management', subtitle:'Track maintenance tasks across the farm' },
  '/groups': { button:'printerGroupsBtn', dialog:'printerGroupsDialog', title:'Printer groups', topbarTitle:'Farm management', subtitle:'Organise printers for scheduling and maintenance' },
  '/reports': { button:'reportsBtn', dialog:'reportingDialog', title:'Reports & finance', topbarTitle:'Farm management', subtitle:'Review farm performance, material costs and selling prices' },
  '/alerts': { button:'alertsSettingsBtn', dialog:'alertsDialog', title:'Alerts & notifications', topbarTitle:'Farm management', subtitle:'Review alerts and notification settings' },
  '/backup': { button:'backupRecoveryBtn', dialog:'backupRecoveryDialog', title:'Backup & recovery', topbarTitle:'Farm management', subtitle:'Protect and restore controller data' },
  '/diagnostics': { button:'diagnosticsBtn', dialog:'diagnosticsDialog', title:'Diagnostics', topbarTitle:'Farm management', subtitle:'Review controller health and diagnostic logs' },
  '/licence': { button:'licenseBtn', dialog:'licenseDialog', title:'Licence', subtitle:'Review controller edition and licence status' },
  '/simulator': { dialog:'simulatorPage', title:'Printer simulator', subtitle:'Manage simulated printers and loopback endpoints' },
  '/users': { button:'usersBtn', dialog:'usersDialog', title:'Users & settings', topbarTitle:'Users & settings', subtitle:'Manage user accounts and controller settings' }
};
const workspaceMain = document.querySelector('body > main');
const simulatorFrameTemplate = document.querySelector('#simulatorFrameTemplate');
let simulatorFrame = null;
// Bind route title and subtitle separately to avoid duplicate context labels.
const topbarContextTitle = document.querySelector('#topbarContextTitle');
const topbarContextSubtitle = document.querySelector('#topbarContextSubtitle');
let activeRoute = '/';

let activeBackupTab = 'overview';
let backupUiStatusItems = [];
let backupUiInspection = null;

function publishBackupRecoveryUiState() {
  if (!window.__PFC_PREACT_BACKUP__) return;
  const detail = {
    activeTab:activeBackupTab,
    statusItems:backupUiStatusItems,
    inspection:backupUiInspection
  };
  window.__PFC_BACKUP_UI_STATE__ = detail;
  window.dispatchEvent(new CustomEvent('pfc:backup-ui-state', { detail }));
}

function activateBackupTab(name, focus = false) {
  const validTabs = ['overview','google-drive','one-drive','s3','schedule','restore'];
  const selectedName = validTabs.includes(name) ? name : 'overview';
  activeBackupTab = selectedName;

  if (!window.__PFC_PREACT_BACKUP__) {
    const tabs = Array.from(document.querySelectorAll('[data-backup-tab]'));
    for (const tab of tabs) {
      const active = tab.dataset.backupTab === selectedName;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      tab.tabIndex = active ? 0 : -1;
    }
  }

  for (const panel of backupTabPanels) panel.hidden = panel.dataset.backupPanel !== selectedName;
  if (window.__PFC_PREACT_BACKUP__) publishBackupRecoveryUiState();
  if (focus) document.querySelector(`[data-backup-tab="${selectedName}"]`)?.focus();
}

window.addEventListener('pfc:backup-ui-action', (event) => {
  const action = event?.detail || {};
  if (action.type === 'tab') activateBackupTab(action.value);
});

if (!window.__PFC_PREACT_BACKUP__) {
  for (const tab of backupTabs) {
    tab.addEventListener('click', () => activateBackupTab(tab.dataset.backupTab));
    tab.addEventListener('keydown', (event) => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const current = backupTabs.indexOf(tab);
      const next = event.key === 'Home' ? 0
        : event.key === 'End' ? backupTabs.length - 1
          : event.key === 'ArrowRight' ? (current + 1) % backupTabs.length
            : (current - 1 + backupTabs.length) % backupTabs.length;
      activateBackupTab(backupTabs[next]?.dataset.backupTab, true);
    });
  }
}

function normaliseControllerRoute(pathname) {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return controllerRoutes[clean] ? clean : '/';
}

function setSimulatorVisible(visible) {
  if (visible === Boolean(simulatorFrame)) return;
  if (visible) {
    simulatorFrame = simulatorFrameTemplate.content.firstElementChild.cloneNode(true);
    simulatorFrame.addEventListener('load', syncSimulatorTheme);
    simulatorFrameTemplate.after(simulatorFrame);
  } else {
    // Removing the frame also closes its live event stream.
    simulatorFrame.remove();
    simulatorFrame = null;
  }
}

function renderControllerRoute(pathname, { invoke = true } = {}) {
  const routePath = normaliseControllerRoute(pathname);
  const route = controllerRoutes[routePath];
  activeRoute = routePath;
  document.body.dataset.route = routePath;
  // Bulk controls only operate from the Dashboard; leaving it clears selections.
  if (routePath !== '/' && selectionMode) setSelectionMode(false);
  document.querySelectorAll('.sidebar-item[data-route]').forEach((item) => {
    const current = item.dataset.route === routePath;
    item.classList.toggle('active', current);
    if (current) item.setAttribute('aria-current','page');
    else item.removeAttribute('aria-current');
  });
  document.querySelectorAll('.route-page').forEach((page) => {
    page.hidden = page.id !== route.dialog;
  });
  if (invoke) setSimulatorVisible(routePath === '/simulator');
  if (invoke && routePath === '/') void loadDashboardHistory();
  if (routePath !== '/') dashboardHistoryRequest?.abort();
  if (topbarContextTitle) topbarContextTitle.textContent = route.topbarTitle || route.title;
  if (topbarContextSubtitle) topbarContextSubtitle.textContent = route.subtitle;
  if (invoke && route.button) {
    const button = document.querySelector(`#${route.button}`);
    if (button) {
      const event = new MouseEvent('click', { bubbles:true, cancelable:true });
      Object.defineProperty(event, '__controllerRouteInvoke', { value:true });
      button.dispatchEvent(event);
    }
  }
  window.scrollTo({ top:0, behavior:'smooth' });
}
function navigateController(routePath, { printerId, queueView, groupId } = {}) {
  const target = normaliseControllerRoute(routePath);
  const search = queueView ? productionQueueSearch(queueView, groupId)
    : printerId ? `?${new URLSearchParams({ printer:printerId })}` : '';
  if (location.pathname + location.search !== target + search) history.pushState({}, '', target + search);
  renderControllerRoute(target);
}
document.querySelectorAll('.sidebar-item[data-route]').forEach((item) => {
  item.addEventListener('click', (event) => {
    if (event.__controllerRouteInvoke) return;
    event.preventDefault();
    const routePath = item.dataset.route;
    if (!routePath) return;
    if (activeRoute === routePath && routePath !== '/' && !location.search) return;
    navigateController(routePath);
  }, true);
});
document.querySelectorAll('[data-clear-printer-scope]').forEach(button => {
  button.addEventListener('click', () => navigateController(button.dataset.clearPrinterScope));
});
window.addEventListener('popstate', () => renderControllerRoute(location.pathname));

function syncModernSidebar(open = document.body.classList.contains('sidebar-open')) {
  const visible = mobileSidebarQuery.matches && Boolean(open);
  document.body.classList.toggle('sidebar-open', visible);
  sidebarToggle?.setAttribute('aria-expanded', String(visible));
  sidebarToggle?.setAttribute('aria-label', visible ? 'Close navigation' : 'Open navigation');
  // Off-screen mobile navigation must never be reachable with keyboard Tab.
  // Desktop sidebar remains available regardless of drawer state.
  if (sidebarEl) {
    sidebarEl.inert = mobileSidebarQuery.matches && !visible;
    if (visible) {
      sidebarEl.setAttribute('role','dialog');
      sidebarEl.setAttribute('aria-modal','true');
    } else {
      sidebarEl.removeAttribute('role');
      sidebarEl.removeAttribute('aria-modal');
    }
  }
}
function closeModernSidebar({ restoreFocus = false } = {}) {
  document.body.classList.remove('sidebar-open');
  sidebarToggle?.setAttribute('aria-expanded', 'false');
  syncModernSidebar(false);
  if (restoreFocus && mobileSidebarQuery.matches) sidebarToggle?.focus({preventScroll:true});
}
sidebarToggle?.addEventListener('click', () => {
  const open = document.body.classList.toggle('sidebar-open');
  sidebarToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  syncModernSidebar(open);
  if (open) {
    const current = sidebarEl?.querySelector('.sidebar-item.active');
    (current || sidebarEl?.querySelector('.sidebar-item'))?.focus({preventScroll:true});
  } else sidebarToggle?.focus({preventScroll:true});
});
sidebarBackdrop?.addEventListener('click', () => closeModernSidebar({restoreFocus:true}));
mobileSidebarQuery.addEventListener('change', () => syncModernSidebar(false));
syncModernSidebar(false);
dashboardHomeBtn?.addEventListener('click', () => {
  closeModernSidebar();
  window.scrollTo({ top:0, behavior:'smooth' });
});
document.querySelectorAll('.sidebar-nav .sidebar-item, .sidebar-foot .sidebar-item, .sidebar-quick-add')
  .forEach((item) => {
    item.addEventListener('click', () => {
      if (mobileSidebarQuery.matches) {
        closeModernSidebar();
        // Moving the keyboard position to page context makes mobile route
        // changes understandable to keyboard and screen-reader users.
        if (item.dataset.route) topbarContextTitle?.focus({preventScroll:true});
      }
    });
  });
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && document.body.classList.contains('sidebar-open')) {
    event.preventDefault();
    closeModernSidebar({restoreFocus:true});
  }
  if (event.key !== 'Tab' || !mobileSidebarQuery.matches
    || !document.body.classList.contains('sidebar-open') || !sidebarEl) return;
  const focusable = [...sidebarEl.querySelectorAll('a[href],button:not(:disabled),[tabindex]:not([tabindex="-1"])')]
    .filter((node) => !node.inert && node.getClientRects().length);
  const first = focusable[0], last = focusable.at(-1);
  if (!first || !last) return;
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();first.focus();
  }
});
for (const route of Object.values(controllerRoutes)) {
  if (!route.dialog) continue;
  const page = document.querySelector(`#${route.dialog}`);
  if (!page) continue;
  page.classList.add('route-page');
  workspaceMain?.appendChild(page);
  page.showModal = () => {
    page.hidden = false;
  };
  page.show = page.showModal;
  page.close = () => {
    page.hidden = true;
    page.dispatchEvent(new Event('close'));
  };
}

let fleet = [];
let adapters = [];
let queueState = { jobs:[], queued:0, active:0, history:0, needsReview:0, awaitingClearance:0, bedClearance:[], productionBatches:[] };
let queuePointerInteractionActive = false;
let queueRenderPending = false;
let queueInteractionReleaseTimer = null;
const pendingBedClearanceActions = new Set();
let alertsSummaryState = { unreadCount:0, attentionUnreadCount:0, recent:[] };
let libraryState = { files:[] };
let librarySelectedFileId = null;
let libraryActionBusy = false;
let libraryReadinessRequestInFlight = false;
let libraryReadinessLastRequest = 0;
let libraryReadinessRefreshTimer = null;
let librarySortKey = 'added';
let librarySortDirection = 'desc';
let libraryCurrentPage = 0;
let printerGroupsState = { version:1, groups:[] };
let libraryMetadataFile = null;
let libraryFilamentCatalogue = [];
let queueAddLibraryFile = null;
let licenseState = null;
let diagnosticsState = null;
let diagnosticsSearchTimer = null;
let eventSource = null;
let currentPrinterId = null;
let printerOpenRequestId = 0;
let lastDiscoveryAt = 0;
let reorderInProgress = false;
let reorderSaveTimer = null;
let selectionMode = false;
let batchBusy = false;
let pendingBatchAction = null;
let dashboardFilter = 'all';
let dashboardGroupId = '';
let dashboardHistory = null;
let dashboardHistoryRequest = null;
let renderedDashboardHistory;
let dashboardViewMode = 'cards';
let dashboardTableSort = { key:'', direction:'asc' };
const DASHBOARD_FILTER_LABELS = Object.freeze({ all:'All Printers', online:'Online', printing:'Printing', attention:'Needs attention', maintenance:'Maintenance' });
const printerMap = createPrinterMapPage({
  api,
  canEdit:() => !document.body.dataset.authRole || document.body.dataset.authRole === 'administrator',
  openPrinter,
  openAlerts:printerId => navigateController('/alerts', { printerId }),
  openQueue:printerId => navigateController('/queue', { printerId }),
  clearBed:['', 'administrator', 'operator'].includes(document.body.dataset.authRole || '') ? confirmBedCleared : null
});
document.querySelector('#printerMapBtn').addEventListener('click', event => {
  if (!event.__controllerRouteInvoke) return;
  updatePrinterMap();
  printerMap.load();
});
renderControllerRoute(location.pathname, { invoke:false });

// The first route render makes the correct routed page visible without invoking
// page-specific loaders before their module listeners are registered. Once all
// module scripts have finished loading, re-activate the current route through
// its normal open action so direct browser refreshes populate route data too.
// Authentication gate imports auxiliary page modules after app.js. Only invoke
// the initial route after all page-specific listeners have registered.
window.__PFC_REACTIVATE_ROUTE__ = () => renderControllerRoute(location.pathname);

const FILAMENT_COLOR_FAMILIES = Object.freeze([
  { value:'black', label:'Black', representative:'#111111' },
  { value:'white', label:'White', representative:'#FFFFFF' },
  { value:'grey', label:'Grey', representative:'#808080' },
  { value:'red', label:'Red', representative:'#FF0000' },
  { value:'orange', label:'Orange', representative:'#FF6600' },
  { value:'yellow', label:'Yellow', representative:'#FFD400' },
  { value:'green', label:'Green', representative:'#00A651' },
  { value:'cyan', label:'Cyan', representative:'#00B7EB' },
  { value:'blue', label:'Blue', representative:'#0066FF' },
  { value:'purple', label:'Purple', representative:'#8000FF' },
  { value:'pink', label:'Pink', representative:'#FF69B4' },
  { value:'brown', label:'Brown', representative:'#8B4513' }
]);

function filamentColorFamilyOption(value) {
  return FILAMENT_COLOR_FAMILIES.find((item) => item.value === String(value || '').trim().toLowerCase()) || null;
}

function filamentColorFamilyLabel(item) {
  return item?.label || '';
}

function filamentColorFamilySwatchStyle(item) {
  return item?.representative ? `background:${item.representative}` : '';
}

function colorFamilyDropdownMarkup({ value = '', inputAttributes = '', disabled = false, placeholder = 'Select colour family' } = {}) {
  const selected = filamentColorFamilyOption(value);
  const selectedMarkup = selected
    ? `<span class="color-family-selected"><i class="color-family-square" style="${escapeHtml(filamentColorFamilySwatchStyle(selected))}"></i><span>${escapeHtml(selected.label)}</span></span>`
    : `<span class="color-family-selected placeholder"><span>${escapeHtml(placeholder)}</span></span>`;
  return `<details class="color-family-dropdown${disabled ? ' disabled' : ''}" data-color-family-dropdown${disabled ? ' data-disabled="1"' : ''}>
    <summary>${selectedMarkup}<span class="color-family-caret">▾</span></summary>
    <div class="color-family-menu">
      ${FILAMENT_COLOR_FAMILIES.map((item) => `<button type="button" class="color-family-option${item.value === selected?.value ? ' selected' : ''}" data-color-family-option="${item.value}"><i class="color-family-square" style="${escapeHtml(filamentColorFamilySwatchStyle(item))}"></i><span>${escapeHtml(item.label)}</span></button>`).join('')}
    </div>
    <input type="hidden" data-color-family-value ${inputAttributes} value="${escapeHtml(selected?.value || '')}"${disabled ? ' disabled' : ''}>
  </details>`;
}

function setColorFamilyDropdownValue(input, value) {
  if (!input) return;
  const dropdown = input.closest('[data-color-family-dropdown]');
  const option = filamentColorFamilyOption(value);
  input.value = option?.value || '';
  if (!dropdown) return;
  const selected = dropdown.querySelector('.color-family-selected');
  if (selected) {
    selected.classList.toggle('placeholder', !option);
    selected.innerHTML = option
      ? `<i class="color-family-square" style="${escapeHtml(filamentColorFamilySwatchStyle(option))}"></i><span>${escapeHtml(option.label)}</span>`
      : '<span>Select colour family</span>';
  }
  dropdown.querySelectorAll('[data-color-family-option]').forEach((button) => {
    button.classList.toggle('selected', button.dataset.colorFamilyOption === option?.value);
  });
}

function bindColorFamilyDropdowns(root) {
  root?.querySelectorAll('[data-color-family-dropdown]').forEach((dropdown) => {
    if (dropdown.dataset.bound === '1') return;
    dropdown.dataset.bound = '1';
    bindFilamentColourPopup(dropdown);
    dropdown.querySelectorAll('[data-color-family-option]').forEach((button) => {
      button.onclick = () => {
        if (dropdown.dataset.disabled === '1') return;
        const input = dropdown.querySelector('[data-color-family-value]');
        setColorFamilyDropdownValue(input, button.dataset.colorFamilyOption);
        dropdown.open = false;
        input?.dispatchEvent(new Event('change', { bubbles:true }));
      };
    });
    dropdown.addEventListener('toggle', () => {
      if (dropdown.open && dropdown.dataset.disabled === '1') dropdown.open = false;
    });
  });
}

function filamentColorFamilyFromHex(value) {
  const color = normalizeColor(value);
  if (!color) return null;
  const rgb = {
    r:Number.parseInt(color.slice(1, 3), 16),
    g:Number.parseInt(color.slice(3, 5), 16),
    b:Number.parseInt(color.slice(5, 7), 16)
  };
  const channels = [rgb.r, rgb.g, rgb.b].map((channel) => channel / 255);
  const max = Math.max(...channels);
  const min = Math.min(...channels);
  const delta = max - min;
  const lightness = (max + min) / 2;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  if (Math.max(rgb.r, rgb.g, rgb.b) < 32 && saturation < 0.5) return 'black';
  if (Math.min(rgb.r, rgb.g, rgb.b) > 235 && Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b) < 18) return 'white';
  if (delta < (16 / 255) || saturation < 0.12) return lightness > 0.92 ? 'white' : 'grey';

  let hue;
  if (max === channels[0]) hue = 60 * (((channels[1] - channels[2]) / delta) % 6);
  else if (max === channels[1]) hue = 60 * (((channels[2] - channels[0]) / delta) + 2);
  else hue = 60 * (((channels[0] - channels[1]) / delta) + 4);
  if (hue < 0) hue += 360;
  if (hue >= 15 && hue < 50 && lightness < 0.45) return 'brown';
  if ((hue >= 330 || hue < 15) && lightness >= 0.75) return 'pink';
  if (hue >= 345 || hue < 15) return 'red';
  if (hue < 45) return 'orange';
  if (hue < 70) return 'yellow';
  if (hue < 165) return 'green';
  if (hue < 200) return 'cyan';
  if (hue < 260) return 'blue';
  if (hue < 315) return 'purple';
  if (hue < 345) return 'pink';
  return null;
}

function filamentSourceFamily(source = {}) {
  return filamentColorFamilyOption(source.colorFamily)?.value || filamentColorFamilyFromHex(source.color);
}
const selectedPrinterIds = new Set();
const toolOffsetActionLocks = new Map();

const DASHBOARD_VIEW_STORAGE_KEY = 'printer-fleet-dashboard-view';

function savedDashboardViewMode() {
  try {
    const value = localStorage.getItem(DASHBOARD_VIEW_STORAGE_KEY);
    return value === 'table' || value === 'cards' ? value : null;
  } catch {
    return null;
  }
}

function dashboardTableSortValue(printer, key) {
  if (key === 'name') return String(printer?.name || '');
  if (key === 'status') return String(stateName(printer) || '');
  if (key === 'progress') return Number(printer?.status?.progress || 0);
  if (key === 'remaining') {
    const remaining = Number(printer?.status?.remainingSeconds);
    return Number.isFinite(remaining) && remaining > 0 ? remaining : null;
  }
  return null;
}

function compareDashboardTablePrinters(left, right) {
  const { key, direction } = dashboardTableSort;
  const leftValue = dashboardTableSortValue(left, key);
  const rightValue = dashboardTableSortValue(right, key);

  if (key === 'remaining') {
    const leftMissing = leftValue == null;
    const rightMissing = rightValue == null;
    if (leftMissing !== rightMissing) return leftMissing ? 1 : -1;
  }

  let result = 0;
  if (typeof leftValue === 'number' && typeof rightValue === 'number') {
    result = leftValue - rightValue;
  } else {
    result = String(leftValue ?? '').localeCompare(String(rightValue ?? ''), undefined, { numeric:true, sensitivity:'base' });
  }
  return direction === 'desc' ? -result : result;
}

function updateDashboardTableSortHeader() {
  for (const button of fleetTableHeader?.querySelectorAll('[data-table-sort]') || []) {
    const active = dashboardTableSort.key === button.dataset.tableSort;
    const direction = active ? dashboardTableSort.direction : '';
    const header = button.closest('[role="columnheader"]');
    header?.setAttribute('aria-sort', active ? (direction === 'desc' ? 'descending' : 'ascending') : 'none');
    button.classList.toggle('active', active);
    button.setAttribute('aria-label', `Sort by ${button.textContent.trim().replace(/[↕▲▼]/g, '').trim()}${active ? `, currently ${direction === 'desc' ? 'descending' : 'ascending'}` : ''}`);
    const indicator = button.querySelector('.fleet-table-sort-indicator');
    if (indicator) indicator.textContent = !active ? '↕' : direction === 'desc' ? '▼' : '▲';
  }
}

function dashboardTableOrderMap() {
  if (dashboardViewMode !== 'table' || !dashboardTableSort.key) return null;
  const manualOrder = new Map(fleet.map((printer, index) => [printer.id, index]));
  const sorted = fleet.slice().sort((left, right) => {
    const result = compareDashboardTablePrinters(left, right);
    if (result) return result;
    return (manualOrder.get(left.id) ?? Number.MAX_SAFE_INTEGER) - (manualOrder.get(right.id) ?? Number.MAX_SAFE_INTEGER);
  });
  return new Map(sorted.map((printer, index) => [printer.id, index]));
}

function applyDashboardTableSort() {
  if (window.__PFC_PREACT_FLEET__) {
    updateDashboardTableSortHeader();
    publishDashboardPrinterState();
    return;
  }

  const cards = [...fleetEl.querySelectorAll('[data-printer-card]')];
  const order = dashboardTableOrderMap();
  if (!order) {
    for (const card of cards) card.style.removeProperty('order');
    updateDashboardTableSortHeader();
    return;
  }

  for (const card of cards) card.style.order = String(order.get(card.dataset.printerCard) ?? Number.MAX_SAFE_INTEGER);
  updateDashboardTableSortHeader();
}

function setDashboardTableSort(key) {
  if (!['name','status','progress','remaining'].includes(key)) return;
  dashboardTableSort = dashboardTableSort.key === key
    ? { key, direction:dashboardTableSort.direction === 'asc' ? 'desc' : 'asc' }
    : { key, direction:'asc' };
  applyDashboardTableSort();
}

function applyDashboardViewMode(mode, { persist = false } = {}) {
  dashboardViewMode = mode === 'table' ? 'table' : 'cards';
  const tableView = dashboardViewMode === 'table';
  fleetViewport?.classList.toggle('table-view', tableView);
  fleetEl?.classList.toggle('table-view', tableView);
  fleetTableHeader?.classList.toggle('hidden', !tableView || fleet.length === 0);
  applyDashboardTableSort();
  if (!window.__PFC_PREACT_DASHBOARD__ && dashboardViewToggle) {
    dashboardViewToggle.setAttribute('aria-checked', String(tableView));
    dashboardViewToggle.setAttribute('aria-label', `Switch dashboard to ${tableView ? 'card' : 'table'} view`);
    const label = dashboardViewToggle.querySelector('.ui-switch-label');
    if (label) label.textContent = tableView ? 'Table' : 'Cards';
  }
  if (persist) {
    try { localStorage.setItem(DASHBOARD_VIEW_STORAGE_KEY, dashboardViewMode); } catch {}
  }
  publishDashboardUiState();
}

applyDashboardViewMode(savedDashboardViewMode() || 'cards');
if (!window.__PFC_PREACT_DASHBOARD__) {
  dashboardViewToggle?.addEventListener('click', () => {
    applyDashboardViewMode(dashboardViewMode === 'table' ? 'cards' : 'table', { persist:true });
  });
}

fleetTableHeader?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-table-sort]');
  if (!button) return;
  setDashboardTableSort(button.dataset.tableSort);
});

const THEME_STORAGE_KEY = 'printer-fleet-theme';
const themeMedia = window.matchMedia('(prefers-color-scheme: light)');

function savedTheme() {
  try {
    const value = localStorage.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function applyTheme(theme, { persist = false } = {}) {
  const next = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  document.documentElement.style.colorScheme = next;
  syncSimulatorTheme();
  themeColorMeta?.setAttribute('content', next === 'light' ? '#eef3f7' : '#0c1015');
  if (themeToggle) {
    const dark = next === 'dark';
    themeToggle.setAttribute('aria-checked', String(dark));
    themeToggle.setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} mode`);
    const label = themeToggle.querySelector('.ui-switch-label');
    if (label) label.textContent = dark ? 'Dark' : 'Light';
  }
  if (persist) {
    try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch {}
  }
}

function syncSimulatorTheme() {
  const root = simulatorFrame?.contentDocument?.documentElement;
  if (root) root.dataset.theme = document.documentElement.dataset.theme;
}

applyTheme(document.documentElement.dataset.theme || (themeMedia.matches ? 'light' : 'dark'));
themeToggle?.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark', { persist:true });
});
themeMedia.addEventListener('change', (event) => {
  if (!savedTheme()) applyTheme(event.matches ? 'light' : 'dark');
});

function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, (ch) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' }[ch]));
}

function showUiToast(message, { title = '', tone = 'info', durationMs = 3600 } = {}) {
  if (!window.__PFC_PREACT_DASHBOARD__) return;
  window.dispatchEvent(new CustomEvent('pfc:toast', {
    detail:{ title, message, tone, durationMs }
  }));
}

function printerModelLabel(printer) {
  if (printer?.adapterType === 'snapmaker-u1') return 'Snapmaker U1';
  return String(printer?.model || '');
}

function dashboardPrinterImageKey(printer) {
  return printerArtworkKey(printer);
}

function printerTargetValue(target) {
  if (!target?.adapterType || !target?.model) return '';
  return `${target.adapterType}|${target.model}`;
}

function parsePrinterTargetValue(value) {
  const text = String(value || '').trim();
  if (!text) return null;
  const splitAt = text.indexOf('|');
  if (splitAt <= 0 || splitAt >= text.length - 1) throw new Error('Choose a valid printer type');
  return { adapterType:text.slice(0, splitAt), model:text.slice(splitAt + 1) };
}

function printerTargetLabel(target) {
  if (!target?.adapterType || !target?.model) return 'Any supported printer';
  const adapter = adapters.find((item) => String(item.type) === String(target.adapterType));
  const manufacturer = String(adapter?.manufacturer || '').trim();
  return [manufacturer, target.model].filter(Boolean).join(' ') || String(target.model);
}

function printerTargetOptionsMarkup() {
  const choices = [];
  for (const adapter of adapters) {
    for (const model of Array.isArray(adapter.models) ? adapter.models : []) {
      choices.push({
        value:`${adapter.type}|${model}`,
        label:[adapter.manufacturer, model].filter(Boolean).join(' ')
      });
    }
  }
  choices.sort((left, right) => left.label.localeCompare(right.label, undefined, { numeric:true, sensitivity:'base' }));
  return [
    '<option value="">Any supported printer</option>',
    ...choices.map((choice) => `<option value="${escapeHtml(choice.value)}">${escapeHtml(choice.label)}</option>`)
  ].join('');
}

function populateLibraryPrinterTargetOptions() {
  const markup = printerTargetOptionsMarkup();
  for (const select of [libraryPrinterTargetInput, libraryMetadataPrinterTarget, queueAddPrinterTargetInput]) {
    if (!select) continue;
    const previous = select.value;
    select.innerHTML = markup;
    if ([...select.options].some((option) => option.value === previous)) select.value = previous;
  }
}

function canonicalLibraryMaterial(value) {
  const text = String(value || '').trim().toUpperCase();
  return text ? text.replace(/[^A-Z0-9]/g, '') : '';
}

function libraryFilamentLabel(item = {}) {
  const identity = [
    item.material || 'Filament',
    item.brand || null,
    item.product || null
  ].filter(Boolean).join(' · ');
  const suffix = [
    item.colour || null,
    Number.isFinite(Number(item.costPerKg)) ? `${item.currency || 'GBP'} ${Number(item.costPerKg).toFixed(2)}/kg` : null
  ].filter(Boolean).join(' · ');
  return suffix ? `${identity} — ${suffix}` : identity;
}

function normalizedLibraryProfileHint(value) {
  return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function automaticLibraryFilamentMatch(tool, candidates) {
  if (!Array.isArray(candidates) || candidates.length < 2) return candidates?.[0] || null;
  const preset = normalizedLibraryProfileHint(tool?.filamentPreset);
  const vendor = normalizedLibraryProfileHint(tool?.filamentVendor);
  if (!preset && !vendor) return null;
  const materialKey = canonicalLibraryMaterial(tool?.material);

  const scored = candidates.map((item) => {
    const brand = normalizedLibraryProfileHint(item?.brand);
    const product = normalizedLibraryProfileHint(item?.product);
    const brandMatchesVendor = Boolean(brand && vendor && (brand === vendor || brand.includes(vendor) || vendor.includes(brand)));
    const brandInPreset = Boolean(brand && preset && preset.includes(brand));
    const productIsSpecific = Boolean(product && product.length >= 4 && product !== materialKey);
    const productInPreset = Boolean(productIsSpecific && preset && preset.includes(product));
    return {
      item,
      strong:productInPreset && (!brand || brandInPreset || brandMatchesVendor),
      brand:brandInPreset || brandMatchesVendor
    };
  });
  const strong = scored.filter((entry) => entry.strong);
  if (strong.length === 1) return strong[0].item;
  if (strong.length > 1) return null;
  const brandMatches = scored.filter((entry) => entry.brand);
  return brandMatches.length === 1 ? brandMatches[0].item : null;
}

async function loadLibraryFilamentCatalogue() {
  const payload = await api('/api/filaments');
  libraryFilamentCatalogue = Array.isArray(payload.filaments) ? payload.filaments : [];
  return libraryFilamentCatalogue;
}

function renderLibraryFilamentAssignments(file = libraryMetadataFile) {
  if (!libraryFilamentAssignments) return;
  const tools = Array.isArray(file?.requirements?.logicalTools) ? file.requirements.logicalTools : [];
  if (!tools.length) {
    libraryFilamentAssignments.innerHTML = '<div class="subtle">This file does not expose logical filament metadata for costing.</div>';
    return;
  }

  const assignments = file?.filamentAssignments && typeof file.filamentAssignments === 'object'
    ? file.filamentAssignments
    : {};
  libraryFilamentAssignments.innerHTML = tools.map((tool) => {
    const index = Number(tool?.index);
    const material = String(tool?.material || '').trim();
    const materialKey = canonicalLibraryMaterial(material);
    const grams = tool?.filamentGrams == null || !Number.isFinite(Number(tool.filamentGrams))
      ? null
      : Number(tool.filamentGrams);
    const assignedId = String(assignments[index] || assignments[String(index)] || '').trim();
    const matching = libraryFilamentCatalogue.filter((item) => canonicalLibraryMaterial(item.material) === materialKey);
    const nonmatching = libraryFilamentCatalogue.filter((item) => canonicalLibraryMaterial(item.material) !== materialKey);
    const assignedExists = assignedId && libraryFilamentCatalogue.some((item) => item.id === assignedId);
    const automaticMatch = automaticLibraryFilamentMatch(tool, matching);
    const automaticLabel = materialKey
      ? (automaticMatch
        ? `Automatic${matching.length > 1 ? ' from slicer profile' : ''} — ${libraryFilamentLabel(automaticMatch)}`
        : matching.length > 1 ? `Choose ${material || 'material'} filament…` : `No ${material || 'matching'} catalogue entry`)
      : 'No explicit assignment';
    const options = [
      `<option value="">${escapeHtml(automaticLabel)}</option>`,
      ...(matching.length ? ['<optgroup label="Matching material">', ...matching.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(libraryFilamentLabel(item))}</option>`), '</optgroup>'] : []),
      ...(nonmatching.length ? ['<optgroup label="Other catalogue entries">', ...nonmatching.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(libraryFilamentLabel(item))}</option>`), '</optgroup>'] : []),
      ...(!assignedExists && assignedId ? [`<option value="${escapeHtml(assignedId)}">Missing catalogue entry — clear or replace</option>`] : [])
    ].join('');
    const usageText = grams == null ? 'Filament usage unavailable' : `${grams.toLocaleString(undefined, { maximumFractionDigits:2 })} g sliced usage`;
    const profileText = [tool?.filamentVendor, tool?.filamentPreset].filter(Boolean).join(' · ');
    const warning = materialKey && matching.length > 1 && !assignedId && !automaticMatch
      ? `<div class="library-filament-assignment-warning">Multiple ${escapeHtml(material)} costs exist and the slicer profile did not identify one unique catalogue filament; choose the exact filament.</div>`
      : (!materialKey ? '<div class="library-filament-assignment-warning">The slicer did not identify this tool material; choose a catalogue entry explicitly.</div>' : '');
    return `<div class="library-filament-assignment">
      <div class="library-filament-tool-meta">
        <strong>T${Number.isInteger(index) ? index : '?'} · ${escapeHtml(material || 'Unknown material')}</strong>
        <span>${escapeHtml(usageText)}</span>
        ${profileText ? `<span>Slicer: ${escapeHtml(profileText)}</span>` : ''}
        ${warning}
      </div>
      <label>Cost filament
        <select data-library-filament-tool-index="${escapeHtml(String(index))}">${options}</select>
      </label>
    </div>`;
  }).join('');

  for (const select of libraryFilamentAssignments.querySelectorAll('[data-library-filament-tool-index]')) {
    const assigned = String(assignments[select.dataset.libraryFilamentToolIndex] || '').trim();
    if ([...select.options].some((option) => option.value === assigned)) select.value = assigned;
  }
}

function collectLibraryFilamentAssignments() {
  const assignments = {};
  for (const select of libraryFilamentAssignments?.querySelectorAll('[data-library-filament-tool-index]') || []) {
    const id = String(select.value || '').trim();
    if (id) assignments[String(select.dataset.libraryFilamentToolIndex)] = id;
  }
  return assignments;
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: options.body ? { 'content-type':'application/json', ...(options.headers || {}) } : options.headers
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function formatDuration(seconds) {
  const value = Number(seconds || 0);
  if (!value) return '—';
  const h = Math.floor(value / 3600);
  const m = Math.floor((value % 3600) / 60);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

function preheatRemainingSeconds(preheat) {
  if (!preheat?.active) return 0;
  const end = new Date(preheat.endsAt || 0).getTime();
  if (Number.isFinite(end) && end > 0) return Math.max(0, Math.ceil((end - Date.now()) / 1000));
  return Math.max(0, Number(preheat.remainingSeconds || 0));
}

function formatCountdown(seconds) {
  const value = Math.max(0, Number(seconds || 0));
  const h = Math.floor(value / 3600);
  const m = Math.floor((value % 3600) / 60);
  const sec = Math.floor(value % 60);
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}m ${String(sec).padStart(2, '0')}s`;
}

function formatLastSeen(value) {
  if (!value) return 'Never';
  const seconds = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 10) return 'Just now';
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  return new Date(value).toLocaleString();
}


function setControllerVersion(version) {
  if (!controllerVersionEl || !version) return;
  controllerVersionEl.textContent = `v${version}`;
}

function formatLicenseDate(value, emptyLabel = '—') {
  const text = String(value || '').trim();
  if (!text) return emptyLabel;
  const date = new Date(`${text}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? text : date.toLocaleDateString();
}

function licenseStatusLabel(license) {
  const status = String(license?.licenseStatus || '').toLowerCase();
  if (status === 'valid') return 'Valid';
  if (status === 'expired') return 'Expired';
  if (status === 'invalid') return 'Invalid';
  if (status === 'not-installed') return 'Not installed';
  if (status === 'development-override') return 'Development override';
  return status ? status.replace(/-/g, ' ') : 'Unknown';
}

function licenseViewModel(license = {}) {
  const printerAllowance = license.maxPrinters == null
    ? 'Unlimited'
    : `${license.maxPrinters} physical printers`;
  const customer = license.customer || (license.edition === 'community' ? 'Community user' : '—');
  const type = license.licenseType
    ? license.licenseType.charAt(0).toUpperCase() + license.licenseType.slice(1)
    : '—';
  const expiry = license.licenseType === 'perpetual' && !license.expiresAt
    ? 'Never'
    : formatLicenseDate(license.expiresAt);
  const updateEntitlement = license.updatesUntil
    ? `${formatLicenseDate(license.updatesUntil)}${license.updatesExpired ? ' · expired' : ''}`
    : '—';

  return {
    edition:String(license.label || 'Community Edition'),
    status:licenseStatusLabel(license),
    statusKey:String(license.licenseStatus || 'unknown'),
    items:[
      { label:'Customer', value:String(customer) },
      { label:'Licence ID', value:String(license.licenseId || '—') },
      { label:'Licence type', value:String(type) },
      { label:'Printer allowance', value:String(printerAllowance) },
      { label:'Expires', value:String(expiry) },
      { label:'Feature updates until', value:String(updateEntitlement) },
      { label:'Signature key', value:String(license.signatureKeyId || '—') },
      { label:'Source', value:String(license.source || '—') }
    ],
    filePath:String(license.licenseFile || 'Application directory / license.json'),
    warning:String(license.configurationWarning || '')
  };
}

function publishLicenseUiState(license = licenseState || {}) {
  if (!window.__PFC_PREACT_LICENSE__) return;
  const detail = licenseViewModel(license);
  window.__PFC_LICENSE_UI_STATE__ = detail;
  window.dispatchEvent(new CustomEvent('pfc:license-ui-state', { detail }));
}

function renderLicenseDialog() {
  if (!licenseDetails) return;
  const license = licenseState || {};

  if (window.__PFC_PREACT_LICENSE__) {
    publishLicenseUiState(license);
  } else {
    const view = licenseViewModel(license);
    licenseDetails.innerHTML = `
      <div class="license-status-card">
        <div>
          <span class="license-status-label">Current edition</span>
          <strong>${escapeHtml(view.edition)}</strong>
        </div>
        <span class="license-status-pill" data-license-status="${escapeHtml(view.statusKey)}">${escapeHtml(view.status)}</span>
      </div>
      <div class="license-info-grid">
        ${view.items.map((item) => `<div><span>${escapeHtml(item.label)}</span><strong>${escapeHtml(item.value)}</strong></div>`).join('')}
      </div>
      <div class="license-file-path"><span>Licence file</span><code>${escapeHtml(view.filePath)}</code></div>
      ${view.warning ? `<div class="license-dialog-warning">${escapeHtml(view.warning)}</div>` : ''}
    `;
  }

  const submit = licenseInstallForm?.querySelector('button[type="submit"]');
  if (submit) submit.textContent = license.licenseStatus === 'valid' ? 'Replace licence' : 'Install licence';
}

function diagnosticStatusTime(value) {
  if (!value) return 'Off';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function formatDiagnosticBytes(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  return `${Math.round(bytes / 1024 / 1024)} MB`;
}

function diagnosticsStatusViewModel(status = {}) {
  const loggingAvailable = status.enabled !== false;
  const items = [
    { label:'Logging', value:loggingAvailable ? 'Enabled' : 'Unavailable', code:false },
    { label:'Logging level', value:String(status.level || 'info').toUpperCase(), code:false },
    { label:'Log location', value:String(status.logDir || '—'), code:true },
    {
      label:'Rotation',
      value:status.maxFileBytes
        ? `${Math.round(status.maxFileBytes / 1024 / 1024)} MB × ${status.retainedFiles || '—'} files`
        : '—',
      code:false
    }
  ];
  if (status.memory) {
    items.push(
      {
        label:'Heap memory',
        value:`${formatDiagnosticBytes(status.memory.heapUsedBytes)} / ${formatDiagnosticBytes(status.memory.heapLimitBytes)} · ${status.memory.heapUsedPercent ?? '—'}% · ${String(status.memory.state || 'normal').toUpperCase()}`,
        code:false
      },
      { label:'Process RSS', value:formatDiagnosticBytes(status.memory.rssBytes), code:false }
    );
  }
  return items;
}

function diagnosticsEntriesViewModel(entries = []) {
  return entries.slice().reverse().map((entry, index) => ({
    key:String(entry.id || `${entry.timestamp || ''}:${entry.subsystem || ''}:${index}`),
    level:String(entry.level || 'INFO'),
    levelClass:String(entry.level || 'INFO').toLowerCase(),
    subsystem:String(entry.subsystem || 'controller'),
    time:diagnosticStatusTime(entry.timestamp),
    message:String(entry.message || ''),
    meta:entry.meta && Object.keys(entry.meta).length ? JSON.stringify(entry.meta, null, 2) : ''
  }));
}

function publishDiagnosticsUiState(payload = {}) {
  if (!window.__PFC_PREACT_DIAGNOSTICS__) return;
  const detail = {
    statusItems:diagnosticsStatusViewModel(payload?.status || diagnosticsState || {}),
    entries:diagnosticsEntriesViewModel(Array.isArray(payload?.entries) ? payload.entries : [])
  };
  window.__PFC_DIAGNOSTICS_UI_STATE__ = detail;
  window.dispatchEvent(new CustomEvent('pfc:diagnostics-ui-state', { detail }));
}

function renderDiagnostics(payload) {
  diagnosticsState = payload?.status || diagnosticsState || {};
  const status = diagnosticsState || {};
  const loggingAvailable = status.enabled !== false;
  if (!window.__PFC_PREACT_DIAGNOSTICS__ && diagnosticsStatus) {
    diagnosticsStatus.innerHTML = `
      <div><span>Logging</span><strong>${loggingAvailable ? 'Enabled' : 'Unavailable'}</strong></div>
      <div><span>Logging level</span><strong>${escapeHtml(String(status.level || 'info').toUpperCase())}</strong></div>
      <div><span>Log location</span><code>${escapeHtml(status.logDir || '—')}</code></div>
      <div><span>Rotation</span><strong>${escapeHtml(status.maxFileBytes ? `${Math.round(status.maxFileBytes / 1024 / 1024)} MB × ${status.retainedFiles || '—'} files` : '—')}</strong></div>
      ${status.memory ? `<div><span>Heap memory</span><strong>${escapeHtml(`${formatDiagnosticBytes(status.memory.heapUsedBytes)} / ${formatDiagnosticBytes(status.memory.heapLimitBytes)} · ${status.memory.heapUsedPercent ?? '—'}% · ${String(status.memory.state || 'normal').toUpperCase()}`)}</strong></div>
      <div><span>Process RSS</span><strong>${escapeHtml(formatDiagnosticBytes(status.memory.rssBytes))}</strong></div>` : ''}
    `;
  }
  const entries = Array.isArray(payload?.entries) ? payload.entries : [];
  if (window.__PFC_PREACT_DIAGNOSTICS__) {
    publishDiagnosticsUiState({ status, entries });
  } else if (diagnosticsLog) {
    diagnosticsLog.innerHTML = entries.length ? entries.slice().reverse().map((entry) => {
      const meta = entry.meta && Object.keys(entry.meta).length ? JSON.stringify(entry.meta, null, 2) : '';
      return `<article class="diagnostic-entry diagnostic-${escapeHtml(String(entry.level || 'INFO').toLowerCase())}">
        <div class="diagnostic-entry-head">
          <span class="diagnostic-level">${escapeHtml(entry.level || 'INFO')}</span>
          <strong>${escapeHtml(entry.subsystem || 'controller')}</strong>
          <time>${escapeHtml(diagnosticStatusTime(entry.timestamp))}</time>
        </div>
        <div class="diagnostic-message">${escapeHtml(entry.message || '')}</div>
        ${meta ? `<pre>${escapeHtml(meta)}</pre>` : ''}
      </article>`;
    }).join('') : '<div class="queue-empty">No matching diagnostic log entries.</div>';
  }
}

async function loadDiagnostics() {
  refreshFrontendRendererStatus();
  if (diagnosticsError) {
    diagnosticsError.textContent = '';
    diagnosticsError.classList.add('hidden');
  }
  const params = new URLSearchParams({ limit:'400' });
  if (diagnosticsLevel?.value) params.set('level', diagnosticsLevel.value);
  if (diagnosticsSearch?.value?.trim()) params.set('search', diagnosticsSearch.value.trim());
  try {
    const result = await api(`/api/diagnostics?${params}`);
    renderDiagnostics(result);
  } catch (error) {
    if (diagnosticsError) {
      diagnosticsError.textContent = error.message;
      diagnosticsError.classList.remove('hidden');
    }
  }
}

async function downloadDiagnosticBundle() {
  const button = diagnosticsBundleBtn;
  const status = document.querySelector('#diagnosticsBundleStatus');
  if (button.disabled) return;
  button.disabled = true;
  status.textContent = 'Preparing diagnostic bundle…';
  const deadline = AbortSignal.timeout(120_000);
  try {
    const response = await fetch('/api/diagnostics/bundle', {
      cache:'no-store', signal:deadline
    });
    if ([401,403].includes(response.status)) {
      throw new Error('Sign in as an administrator to download the diagnostic bundle.');
    }
    if (!response.ok) throw new Error(`The controller could not prepare the diagnostic bundle (HTTP ${response.status}). Try again.`);
    if (response.headers.get('content-type')?.split(';')[0] !== 'application/zip') {
      throw new Error('The controller did not return a ZIP file. Reload the page and try again.');
    }
    const zip = await response.blob();
    const expectedLength = Number(response.headers.get('content-length'));
    if (!zip.size || (expectedLength && !response.headers.has('content-encoding') && zip.size !== expectedLength)) {
      throw new Error('The diagnostic bundle was incomplete. Try downloading it again.');
    }
    const filename = response.headers.get('content-disposition')?.match(/filename="(PrintFarmController-Diagnostics-[\w-]+\.zip)"/i)?.[1];
    const url = URL.createObjectURL(zip);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || 'PrintFarmController-Diagnostics.zip';
    document.body.append(link);
    try {
      link.click();
      status.textContent = 'Diagnostic bundle sent to your browser downloads.';
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    }
  } catch (error) {
    if (deadline.aborted) {
      status.textContent = 'The diagnostic bundle download timed out. Try downloading it again.';
    } else if (error instanceof TypeError) {
      status.textContent = 'The download from the controller was interrupted. Try downloading it again.';
    } else {
      status.textContent = error.message;
    }
  } finally {
    button.disabled = false;
  }
}

function backupStatusTime(value, empty = 'Never') {
  if (!value) return empty;
  const candidate = typeof value === 'object' ? value.createdAt : value;
  const date = new Date(candidate);
  return Number.isNaN(date.getTime()) ? String(candidate || empty) : date.toLocaleString();
}

let googleDriveAuthPollTimer = null;
let googleDriveState = null;
let oneDriveAuthPollTimer = null;
let oneDriveState = null;
let s3State = null;

function clearGoogleDriveAuthPoll() {
  if (googleDriveAuthPollTimer) clearTimeout(googleDriveAuthPollTimer);
  googleDriveAuthPollTimer = null;
}

function updateBackupDestinationVisibility() {
  const destinationType = backupScheduleDestinationType?.value || 'local';
  const cloud = destinationType === 'google-drive' || destinationType === 'one-drive' || destinationType === 's3';
  backupScheduleLocalDestinationField?.classList.toggle('hidden', cloud);
  if (backupTestDestinationBtn) {
    backupTestDestinationBtn.textContent = destinationType === 'google-drive'
      ? 'Test Google Drive'
      : (destinationType === 'one-drive' ? 'Test OneDrive' : (destinationType === 's3' ? 'Test S3' : 'Test destination'));
  }
}

function scheduleGoogleDriveAuthPoll(state) {
  clearGoogleDriveAuthPoll();
  if (!state?.authorizationPending || state?.connected) return;
  const delay = Math.max(5, Number(state.pollIntervalSeconds) || 5) * 1000;
  googleDriveAuthPollTimer = setTimeout(() => {
    googleDriveAuthPollTimer = null;
    pollGoogleDriveAuthorization().catch(() => {});
  }, delay);
}

function renderGoogleDriveStatus(state = {}) {
  googleDriveState = state || {};
  const configured = state.configured === true;
  const connected = state.connected === true;
  const pending = state.authorizationPending === true;
  const customConfigured = state.customConfigured === true;
  const defaultAvailable = state.defaultConfigurationAvailable === true;

  if (googleDriveClientId && document.activeElement !== googleDriveClientId) {
    googleDriveClientId.value = state.customClientId || '';
  }
  if (googleDriveClientSecret && document.activeElement !== googleDriveClientSecret) {
    googleDriveClientSecret.placeholder = customConfigured
      ? 'Saved — leave blank to keep existing secret'
      : 'Enter client secret';
  }
  if (googleDriveAdvancedConfig && !defaultAvailable) googleDriveAdvancedConfig.open = true;

  if (googleDriveStatus) {
    if (!configured) {
      googleDriveStatus.textContent = 'Google Drive needs OAuth configuration. Open Advanced OAuth configuration and enter a client ID and secret.';
    } else if (state.reconnectRequired) {
      googleDriveStatus.textContent = 'Reconnection required. Connect Google Drive again to resume cloud backups.';
    } else if (connected) {
      const source = state.configurationSource === 'ui'
        ? 'custom OAuth'
        : (state.configurationSource === 'environment' ? 'deployment OAuth' : 'built-in OAuth');
      googleDriveStatus.textContent = `Connected using ${source} · Folder: ${state.folderName || 'Print Farm Controller Backups'}`;
    } else if (pending) {
      googleDriveStatus.textContent = 'Waiting for Google authorization…';
    } else if (state.configurationSource === 'ui') {
      googleDriveStatus.textContent = 'Custom Google OAuth configuration ready. Select Connect to authorize this controller.';
    } else {
      googleDriveStatus.textContent = 'Google Drive is ready. Select Connect to authorize your Google account.';
    }
  }

  if (googleDriveSaveConfigBtn) googleDriveSaveConfigBtn.disabled = false;
  if (googleDriveUseDefaultConfigBtn) {
    googleDriveUseDefaultConfigBtn.disabled = !customConfigured || !defaultAvailable;
    googleDriveUseDefaultConfigBtn.classList.toggle('hidden', !defaultAvailable);
  }
  if (googleDriveConnectBtn) googleDriveConnectBtn.disabled = !configured || connected || pending;
  if (googleDriveTestBtn) googleDriveTestBtn.disabled = !connected;
  if (googleDriveDisconnectBtn) googleDriveDisconnectBtn.disabled = !connected && !pending;
  if (googleDriveBackupBtn) googleDriveBackupBtn.disabled = !connected;
  if (googleDriveCheckAuthBtn) googleDriveCheckAuthBtn.disabled = !pending;

  if (googleDriveAuth) googleDriveAuth.classList.toggle('hidden', !pending);
  if (googleDriveVerificationLink) {
    googleDriveVerificationLink.href = state.verificationUrl || '#';
    googleDriveVerificationLink.classList.toggle('disabled', !state.verificationUrl);
  }
  if (googleDriveUserCode) googleDriveUserCode.textContent = state.userCode || '';

  if (googleDriveError) {
    googleDriveError.textContent = state.lastError || '';
    googleDriveError.classList.toggle('hidden', !state.lastError);
  }
  scheduleGoogleDriveAuthPoll(state);
  updateBackupDestinationVisibility();
}

async function loadGoogleDriveStatus() {
  try {
    const result = await api('/api/integrations/google-drive/status');
    renderGoogleDriveStatus(result.googleDrive || {});
    return result.googleDrive || {};
  } catch (error) {
    if (googleDriveError) {
      googleDriveError.textContent = error.message;
      googleDriveError.classList.remove('hidden');
    }
    return null;
  }
}

async function saveGoogleDriveConfiguration() {
  if (!googleDriveSaveConfigBtn) return;
  const clientId = googleDriveClientId?.value?.trim() || '';
  const clientSecret = googleDriveClientSecret?.value?.trim() || '';

  if (!clientId) {
    if (googleDriveError) {
      googleDriveError.textContent = 'Enter the custom Google OAuth client ID.';
      googleDriveError.classList.remove('hidden');
    }
    googleDriveClientId?.focus();
    return;
  }
  if (!clientSecret && !googleDriveState?.customConfigured) {
    if (googleDriveError) {
      googleDriveError.textContent = 'Enter the custom Google OAuth client secret.';
      googleDriveError.classList.remove('hidden');
    }
    googleDriveClientSecret?.focus();
    return;
  }

  googleDriveSaveConfigBtn.disabled = true;
  if (googleDriveError) {
    googleDriveError.textContent = '';
    googleDriveError.classList.add('hidden');
  }
  if (googleDriveStatus) googleDriveStatus.textContent = 'Saving custom Google OAuth configuration…';
  try {
    const result = await api('/api/integrations/google-drive/config', {
      method:'PUT',
      body:JSON.stringify({ clientId, clientSecret })
    });
    if (googleDriveClientSecret) googleDriveClientSecret.value = '';
    renderGoogleDriveStatus(result.googleDrive || {});
    if (googleDriveStatus) {
      googleDriveStatus.textContent = result.googleDrive?.connected
        ? `Custom OAuth configuration saved · Connected · Folder: ${result.googleDrive.folderName || 'Print Farm Controller Backups'}`
        : 'Custom OAuth configuration saved. Select Connect to authorize this controller.';
    }
  } catch (error) {
    if (googleDriveStatus) googleDriveStatus.textContent = '';
    if (googleDriveError) {
      googleDriveError.textContent = error.message;
      googleDriveError.classList.remove('hidden');
    }
  } finally {
    googleDriveSaveConfigBtn.disabled = false;
  }
}

async function useDefaultGoogleDriveConfiguration() {
  if (!googleDriveUseDefaultConfigBtn || !googleDriveState?.customConfigured) return;
  if (!confirm('Use the default Print Farm Controller Google OAuth configuration?\\n\\nThe current Google account authorization will be cleared and you will need to connect Google Drive again. Existing Google Drive backup files will not be deleted.')) return;

  googleDriveUseDefaultConfigBtn.disabled = true;
  clearGoogleDriveAuthPoll();
  if (googleDriveError) {
    googleDriveError.textContent = '';
    googleDriveError.classList.add('hidden');
  }
  if (googleDriveStatus) googleDriveStatus.textContent = 'Switching to the default Google OAuth configuration…';
  try {
    const result = await api('/api/integrations/google-drive/config', { method:'DELETE' });
    if (googleDriveClientId) googleDriveClientId.value = '';
    if (googleDriveClientSecret) googleDriveClientSecret.value = '';
    renderGoogleDriveStatus(result.googleDrive || {});
    await loadCloudRestoreProviders();
  } catch (error) {
    if (googleDriveStatus) googleDriveStatus.textContent = '';
    if (googleDriveError) {
      googleDriveError.textContent = error.message;
      googleDriveError.classList.remove('hidden');
    }
  } finally {
    if (googleDriveUseDefaultConfigBtn) {
      googleDriveUseDefaultConfigBtn.disabled = !googleDriveState?.customConfigured || !googleDriveState?.defaultConfigurationAvailable;
    }
  }
}

async function startGoogleDriveConnection() {
  if (!googleDriveConnectBtn) return;
  googleDriveConnectBtn.disabled = true;
  if (googleDriveError) {
    googleDriveError.textContent = '';
    googleDriveError.classList.add('hidden');
  }
  if (googleDriveStatus) googleDriveStatus.textContent = 'Starting Google authorization…';
  try {
    const result = await api('/api/integrations/google-drive/connect', { method:'POST' });
    renderGoogleDriveStatus(result.googleDrive || {});
  } catch (error) {
    if (googleDriveStatus) googleDriveStatus.textContent = '';
    if (googleDriveError) {
      googleDriveError.textContent = error.message;
      googleDriveError.classList.remove('hidden');
    }
  } finally {
    if (!googleDriveState?.authorizationPending && !googleDriveState?.connected) googleDriveConnectBtn.disabled = false;
  }
}

async function pollGoogleDriveAuthorization() {
  if (!googleDriveState?.authorizationPending) return;
  if (googleDriveCheckAuthBtn) googleDriveCheckAuthBtn.disabled = true;
  try {
    const result = await api('/api/integrations/google-drive/connect/poll', { method:'POST' });
    renderGoogleDriveStatus(result.googleDrive || {});
    if (result.googleDrive?.connected) {
      await Promise.all([loadBackupStatus(), loadCloudRestoreProviders()]);
    }
  } catch (error) {
    clearGoogleDriveAuthPoll();
    if (googleDriveError) {
      googleDriveError.textContent = error.message;
      googleDriveError.classList.remove('hidden');
    }
  } finally {
    if (googleDriveCheckAuthBtn && googleDriveState?.authorizationPending) googleDriveCheckAuthBtn.disabled = false;
  }
}

async function testGoogleDriveConnection() {
  if (!googleDriveTestBtn) return;
  googleDriveTestBtn.disabled = true;
  if (googleDriveError) {
    googleDriveError.textContent = '';
    googleDriveError.classList.add('hidden');
  }
  if (googleDriveStatus) googleDriveStatus.textContent = 'Testing Google Drive connection…';
  try {
    const result = await api('/api/integrations/google-drive/test', { method:'POST' });
    renderGoogleDriveStatus(result.googleDrive || {});
    if (googleDriveStatus) googleDriveStatus.textContent = `Connection successful · Folder: ${result.connection?.folderName || 'Print Farm Controller Backups'}`;
  } catch (error) {
    if (googleDriveStatus) googleDriveStatus.textContent = '';
    if (googleDriveError) {
      googleDriveError.textContent = error.message;
      googleDriveError.classList.remove('hidden');
    }
  } finally {
    if (googleDriveTestBtn && googleDriveState?.connected) googleDriveTestBtn.disabled = false;
  }
}

async function disconnectGoogleDrive() {
  if (!googleDriveDisconnectBtn) return;
  if (!confirm('Disconnect Google Drive from this controller? Existing backup files in Google Drive will not be deleted.')) return;
  googleDriveDisconnectBtn.disabled = true;
  clearGoogleDriveAuthPoll();
  try {
    const result = await api('/api/integrations/google-drive', { method:'DELETE' });
    renderGoogleDriveStatus(result.googleDrive || {});
    await Promise.all([loadBackupStatus(), loadCloudRestoreProviders()]);
  } catch (error) {
    if (googleDriveError) {
      googleDriveError.textContent = error.message;
      googleDriveError.classList.remove('hidden');
    }
  }
}

async function createGoogleDriveBackup() {
  if (!googleDriveBackupBtn) return;
  googleDriveBackupBtn.disabled = true;
  const original = googleDriveBackupBtn.textContent;
  googleDriveBackupBtn.textContent = 'Backing up…';
  if (googleDriveError) {
    googleDriveError.textContent = '';
    googleDriveError.classList.add('hidden');
  }
  if (googleDriveStatus) googleDriveStatus.textContent = 'Building, verifying and uploading backup…';
  try {
    const result = await api('/api/backup/create/google-drive', { method:'POST' });
    const backup = result.backup || {};
    if (googleDriveStatus) {
      googleDriveStatus.textContent = `Backup uploaded · ${formatBytes(backup.size)} · ${backup.folderName || 'Print Farm Controller Backups'}`;
    }
    await Promise.all([loadBackupStatus(), loadGoogleDriveStatus()]);
  } catch (error) {
    if (googleDriveStatus) googleDriveStatus.textContent = '';
    if (googleDriveError) {
      googleDriveError.textContent = error.message;
      googleDriveError.classList.remove('hidden');
    }
  } finally {
    googleDriveBackupBtn.textContent = original;
    googleDriveBackupBtn.disabled = !googleDriveState?.connected;
  }
}


function clearOneDriveAuthPoll() {
  if (oneDriveAuthPollTimer) clearTimeout(oneDriveAuthPollTimer);
  oneDriveAuthPollTimer = null;
}

function scheduleOneDriveAuthPoll(state) {
  clearOneDriveAuthPoll();
  if (!state?.authorizationPending || state?.connected) return;
  const delay = Math.max(5, Number(state.pollIntervalSeconds) || 5) * 1000;
  oneDriveAuthPollTimer = setTimeout(() => {
    oneDriveAuthPollTimer = null;
    pollOneDriveAuthorization().catch(() => {});
  }, delay);
}

function renderOneDriveStatus(state = {}) {
  oneDriveState = state || {};
  const configured = state.configured === true;
  const connected = state.connected === true;
  const pending = state.authorizationPending === true;
  const customConfigured = state.customConfigured === true;
  const defaultAvailable = state.defaultConfigurationAvailable === true;

  if (oneDriveClientId && document.activeElement !== oneDriveClientId) {
    oneDriveClientId.value = state.customClientId || '';
  }
  if (oneDriveAdvancedConfig && !defaultAvailable) oneDriveAdvancedConfig.open = true;

  if (oneDriveStatus) {
    if (!configured) {
      oneDriveStatus.textContent = 'OneDrive needs OAuth configuration. Open Advanced OAuth configuration and enter a Microsoft application client ID.';
    } else if (state.reconnectRequired) {
      oneDriveStatus.textContent = 'Reconnection required. Connect OneDrive again to resume cloud backups.';
    } else if (connected) {
      const source = state.configurationSource === 'ui'
        ? 'custom OAuth'
        : (state.configurationSource === 'environment' ? 'deployment OAuth' : 'built-in OAuth');
      oneDriveStatus.textContent = `Connected using ${source} · Folder: ${state.folderName || 'Print Farm Controller'}`;
    } else if (pending) {
      oneDriveStatus.textContent = 'Waiting for Microsoft authorization…';
    } else if (state.configurationSource === 'ui') {
      oneDriveStatus.textContent = 'Custom Microsoft OAuth configuration ready. Select Connect to authorize this controller.';
    } else {
      oneDriveStatus.textContent = 'OneDrive is ready. Select Connect to authorize your Microsoft account.';
    }
  }

  if (oneDriveSaveConfigBtn) oneDriveSaveConfigBtn.disabled = false;
  if (oneDriveUseDefaultConfigBtn) {
    oneDriveUseDefaultConfigBtn.disabled = !customConfigured || !defaultAvailable;
    oneDriveUseDefaultConfigBtn.classList.toggle('hidden', !defaultAvailable);
  }
  if (oneDriveConnectBtn) oneDriveConnectBtn.disabled = !configured || connected || pending;
  if (oneDriveTestBtn) oneDriveTestBtn.disabled = !connected;
  if (oneDriveDisconnectBtn) oneDriveDisconnectBtn.disabled = !connected && !pending;
  if (oneDriveBackupBtn) oneDriveBackupBtn.disabled = !connected;
  if (oneDriveCheckAuthBtn) oneDriveCheckAuthBtn.disabled = !pending;

  if (oneDriveAuth) oneDriveAuth.classList.toggle('hidden', !pending);
  if (oneDriveVerificationLink) {
    oneDriveVerificationLink.href = state.verificationUrl || '#';
    oneDriveVerificationLink.classList.toggle('disabled', !state.verificationUrl);
  }
  if (oneDriveUserCode) oneDriveUserCode.textContent = state.userCode || '';

  if (oneDriveError) {
    oneDriveError.textContent = state.lastError || '';
    oneDriveError.classList.toggle('hidden', !state.lastError);
  }
  scheduleOneDriveAuthPoll(state);
  updateBackupDestinationVisibility();
}

async function loadOneDriveStatus() {
  try {
    const result = await api('/api/integrations/one-drive/status');
    renderOneDriveStatus(result.oneDrive || {});
    return result.oneDrive || {};
  } catch (error) {
    if (oneDriveError) {
      oneDriveError.textContent = error.message;
      oneDriveError.classList.remove('hidden');
    }
    return null;
  }
}

async function saveOneDriveConfiguration() {
  if (!oneDriveSaveConfigBtn) return;
  const clientId = oneDriveClientId?.value?.trim() || '';
  if (!clientId) {
    if (oneDriveError) {
      oneDriveError.textContent = 'Enter the custom Microsoft application client ID.';
      oneDriveError.classList.remove('hidden');
    }
    oneDriveClientId?.focus();
    return;
  }

  oneDriveSaveConfigBtn.disabled = true;
  if (oneDriveError) {
    oneDriveError.textContent = '';
    oneDriveError.classList.add('hidden');
  }
  if (oneDriveStatus) oneDriveStatus.textContent = 'Saving custom Microsoft OAuth configuration…';
  try {
    const result = await api('/api/integrations/one-drive/config', {
      method:'PUT',
      body:JSON.stringify({ clientId })
    });
    renderOneDriveStatus(result.oneDrive || {});
    if (oneDriveStatus) {
      oneDriveStatus.textContent = result.oneDrive?.connected
        ? `Custom OAuth configuration saved · Connected · Folder: ${result.oneDrive.folderName || 'Print Farm Controller'}`
        : 'Custom OAuth configuration saved. Select Connect to authorize this controller.';
    }
  } catch (error) {
    if (oneDriveStatus) oneDriveStatus.textContent = '';
    if (oneDriveError) {
      oneDriveError.textContent = error.message;
      oneDriveError.classList.remove('hidden');
    }
  } finally {
    oneDriveSaveConfigBtn.disabled = false;
  }
}

async function useDefaultOneDriveConfiguration() {
  if (!oneDriveUseDefaultConfigBtn || !oneDriveState?.customConfigured) return;
  if (!confirm('Use the default Print Farm Controller Microsoft OAuth configuration?\\n\\nThe current Microsoft account authorization will be cleared and you will need to connect OneDrive again. Existing OneDrive backup files will not be deleted.')) return;

  oneDriveUseDefaultConfigBtn.disabled = true;
  clearOneDriveAuthPoll();
  if (oneDriveError) {
    oneDriveError.textContent = '';
    oneDriveError.classList.add('hidden');
  }
  if (oneDriveStatus) oneDriveStatus.textContent = 'Switching to the default Microsoft OAuth configuration…';
  try {
    const result = await api('/api/integrations/one-drive/config', { method:'DELETE' });
    if (oneDriveClientId) oneDriveClientId.value = '';
    renderOneDriveStatus(result.oneDrive || {});
    await loadCloudRestoreProviders();
  } catch (error) {
    if (oneDriveStatus) oneDriveStatus.textContent = '';
    if (oneDriveError) {
      oneDriveError.textContent = error.message;
      oneDriveError.classList.remove('hidden');
    }
  } finally {
    if (oneDriveUseDefaultConfigBtn) {
      oneDriveUseDefaultConfigBtn.disabled = !oneDriveState?.customConfigured || !oneDriveState?.defaultConfigurationAvailable;
    }
  }
}

async function startOneDriveConnection() {
  if (!oneDriveConnectBtn) return;
  oneDriveConnectBtn.disabled = true;
  if (oneDriveError) {
    oneDriveError.textContent = '';
    oneDriveError.classList.add('hidden');
  }
  if (oneDriveStatus) oneDriveStatus.textContent = 'Starting Microsoft authorization…';
  try {
    const result = await api('/api/integrations/one-drive/connect', { method:'POST' });
    renderOneDriveStatus(result.oneDrive || {});
  } catch (error) {
    if (oneDriveStatus) oneDriveStatus.textContent = '';
    if (oneDriveError) {
      oneDriveError.textContent = error.message;
      oneDriveError.classList.remove('hidden');
    }
  } finally {
    if (!oneDriveState?.authorizationPending && !oneDriveState?.connected) oneDriveConnectBtn.disabled = false;
  }
}

async function pollOneDriveAuthorization() {
  if (!oneDriveState?.authorizationPending) return;
  if (oneDriveCheckAuthBtn) oneDriveCheckAuthBtn.disabled = true;
  try {
    const result = await api('/api/integrations/one-drive/connect/poll', { method:'POST' });
    renderOneDriveStatus(result.oneDrive || {});
    if (result.oneDrive?.connected) {
      await Promise.all([loadBackupStatus(), loadCloudRestoreProviders()]);
    }
  } catch (error) {
    clearOneDriveAuthPoll();
    if (oneDriveError) {
      oneDriveError.textContent = error.message;
      oneDriveError.classList.remove('hidden');
    }
  } finally {
    if (oneDriveCheckAuthBtn && oneDriveState?.authorizationPending) oneDriveCheckAuthBtn.disabled = false;
  }
}

async function testOneDriveConnection() {
  if (!oneDriveTestBtn) return;
  oneDriveTestBtn.disabled = true;
  if (oneDriveError) {
    oneDriveError.textContent = '';
    oneDriveError.classList.add('hidden');
  }
  if (oneDriveStatus) oneDriveStatus.textContent = 'Testing OneDrive connection…';
  try {
    const result = await api('/api/integrations/one-drive/test', { method:'POST' });
    renderOneDriveStatus(result.oneDrive || {});
    if (oneDriveStatus) oneDriveStatus.textContent = `Connection successful · Folder: ${result.connection?.folderName || 'Print Farm Controller'}`;
  } catch (error) {
    if (oneDriveStatus) oneDriveStatus.textContent = '';
    if (oneDriveError) {
      oneDriveError.textContent = error.message;
      oneDriveError.classList.remove('hidden');
    }
  } finally {
    if (oneDriveTestBtn && oneDriveState?.connected) oneDriveTestBtn.disabled = false;
  }
}

async function disconnectOneDrive() {
  if (!oneDriveDisconnectBtn) return;
  if (!confirm('Disconnect OneDrive from this controller? Existing backup files in OneDrive will not be deleted.')) return;
  oneDriveDisconnectBtn.disabled = true;
  clearOneDriveAuthPoll();
  try {
    const result = await api('/api/integrations/one-drive', { method:'DELETE' });
    renderOneDriveStatus(result.oneDrive || {});
    await Promise.all([loadBackupStatus(), loadCloudRestoreProviders()]);
  } catch (error) {
    if (oneDriveError) {
      oneDriveError.textContent = error.message;
      oneDriveError.classList.remove('hidden');
    }
  }
}

async function createOneDriveBackup() {
  if (!oneDriveBackupBtn) return;
  oneDriveBackupBtn.disabled = true;
  const original = oneDriveBackupBtn.textContent;
  oneDriveBackupBtn.textContent = 'Backing up…';
  if (oneDriveError) {
    oneDriveError.textContent = '';
    oneDriveError.classList.add('hidden');
  }
  if (oneDriveStatus) oneDriveStatus.textContent = 'Building, verifying and uploading backup…';
  try {
    const result = await api('/api/backup/create/one-drive', { method:'POST' });
    const backup = result.backup || {};
    if (oneDriveStatus) {
      oneDriveStatus.textContent = `Backup uploaded · ${formatBytes(backup.size)} · ${backup.folderName || 'Print Farm Controller'}`;
    }
    await Promise.all([loadBackupStatus(), loadOneDriveStatus()]);
  } catch (error) {
    if (oneDriveStatus) oneDriveStatus.textContent = '';
    if (oneDriveError) {
      oneDriveError.textContent = error.message;
      oneDriveError.classList.remove('hidden');
    }
  } finally {
    oneDriveBackupBtn.textContent = original;
    oneDriveBackupBtn.disabled = !oneDriveState?.connected;
  }
}

function renderS3Status(state = {}) {
  s3State = state || {};
  const configured = state.configured === true;

  if (s3Endpoint && document.activeElement !== s3Endpoint) s3Endpoint.value = state.endpoint || '';
  if (s3Bucket && document.activeElement !== s3Bucket) s3Bucket.value = state.bucket || '';
  if (s3Region && document.activeElement !== s3Region) s3Region.value = state.region || 'us-east-1';
  if (s3Prefix && document.activeElement !== s3Prefix) s3Prefix.value = state.prefix || 'print-farm-controller/';
  if (s3AccessKeyId && document.activeElement !== s3AccessKeyId) s3AccessKeyId.value = state.accessKeyId || '';
  if (s3AddressingStyle) s3AddressingStyle.value = state.addressingStyle === 'virtual' ? 'virtual' : 'path';
  if (s3AllowInsecureHttp) s3AllowInsecureHttp.checked = state.allowInsecureHttp === true;
  if (s3SecretAccessKey && document.activeElement !== s3SecretAccessKey) {
    s3SecretAccessKey.placeholder = configured
      ? 'Saved — leave blank to keep existing secret'
      : 'Enter secret access key';
  }

  if (s3Status) {
    s3Status.textContent = configured
      ? `Configured · ${state.bucket || 'bucket'} · ${state.region || 'us-east-1'} · ${state.prefix || 'print-farm-controller/'}`
      : 'S3-compatible storage is not configured.';
  }
  if (s3TestBtn) s3TestBtn.disabled = !configured;
  if (s3ClearConfigBtn) s3ClearConfigBtn.disabled = !configured;
  if (s3BackupBtn) s3BackupBtn.disabled = !configured;
  if (s3Error) {
    s3Error.textContent = state.lastError || '';
    s3Error.classList.toggle('hidden', !state.lastError);
  }
  if (s3AdvancedConfig && !configured) s3AdvancedConfig.open = true;
  updateBackupDestinationVisibility();
}

async function loadS3Status() {
  try {
    const result = await api('/api/integrations/s3/status');
    renderS3Status(result.s3 || {});
    return result.s3 || {};
  } catch (error) {
    if (s3Error) {
      s3Error.textContent = error.message;
      s3Error.classList.remove('hidden');
    }
    return null;
  }
}

async function saveS3Configuration() {
  if (!s3SaveConfigBtn) return;
  const payload = {
    endpoint:s3Endpoint?.value?.trim() || '',
    bucket:s3Bucket?.value?.trim() || '',
    region:s3Region?.value?.trim() || 'us-east-1',
    prefix:s3Prefix?.value?.trim() || 'print-farm-controller/',
    accessKeyId:s3AccessKeyId?.value?.trim() || '',
    secretAccessKey:s3SecretAccessKey?.value || '',
    addressingStyle:s3AddressingStyle?.value || 'path',
    allowInsecureHttp:s3AllowInsecureHttp?.checked === true
  };

  if (!payload.endpoint || !payload.bucket || !payload.accessKeyId) {
    if (s3Error) {
      s3Error.textContent = 'Enter the S3 endpoint, bucket and access key ID.';
      s3Error.classList.remove('hidden');
    }
    return;
  }
  if (!payload.secretAccessKey && !s3State?.secretAccessKeyConfigured) {
    if (s3Error) {
      s3Error.textContent = 'Enter the S3 secret access key.';
      s3Error.classList.remove('hidden');
    }
    return;
  }

  s3SaveConfigBtn.disabled = true;
  if (s3Error) {
    s3Error.textContent = '';
    s3Error.classList.add('hidden');
  }
  if (s3Status) s3Status.textContent = 'Saving S3-compatible storage configuration…';
  try {
    const result = await api('/api/integrations/s3/config', {
      method:'PUT',
      body:JSON.stringify(payload)
    });
    if (s3SecretAccessKey) s3SecretAccessKey.value = '';
    renderS3Status(result.s3 || {});
    if (s3Status) s3Status.textContent = 'S3 configuration saved. Select Test to verify bucket access.';
    await loadCloudRestoreProviders();
  } catch (error) {
    if (s3Status) s3Status.textContent = '';
    if (s3Error) {
      s3Error.textContent = error.message;
      s3Error.classList.remove('hidden');
    }
  } finally {
    s3SaveConfigBtn.disabled = false;
  }
}

async function testS3Connection() {
  if (!s3TestBtn) return;
  s3TestBtn.disabled = true;
  if (s3Error) {
    s3Error.textContent = '';
    s3Error.classList.add('hidden');
  }
  if (s3Status) s3Status.textContent = 'Testing S3 bucket access…';
  try {
    const result = await api('/api/integrations/s3/test', { method:'POST' });
    renderS3Status(result.s3 || {});
    if (s3Status) {
      s3Status.textContent = `Connection successful · ${result.connection?.bucket || 'bucket'} · ${result.connection?.prefix || ''}`;
    }
    await loadCloudRestoreProviders();
  } catch (error) {
    if (s3Status) s3Status.textContent = '';
    if (s3Error) {
      s3Error.textContent = error.message;
      s3Error.classList.remove('hidden');
    }
  } finally {
    if (s3TestBtn) s3TestBtn.disabled = !s3State?.configured;
  }
}

async function clearS3Configuration() {
  if (!s3ClearConfigBtn || !s3State?.configured) return;
  if (!confirm('Clear the S3-compatible storage configuration from this controller? Existing backup objects in the bucket will not be deleted.')) return;
  s3ClearConfigBtn.disabled = true;
  try {
    const result = await api('/api/integrations/s3/config', { method:'DELETE' });
    if (s3AccessKeyId) s3AccessKeyId.value = '';
    if (s3SecretAccessKey) s3SecretAccessKey.value = '';
    renderS3Status(result.s3 || {});
    await Promise.all([loadBackupStatus(), loadCloudRestoreProviders()]);
  } catch (error) {
    if (s3Error) {
      s3Error.textContent = error.message;
      s3Error.classList.remove('hidden');
    }
  }
}

async function createS3Backup() {
  if (!s3BackupBtn) return;
  s3BackupBtn.disabled = true;
  const original = s3BackupBtn.textContent;
  s3BackupBtn.textContent = 'Backing up…';
  if (s3Error) {
    s3Error.textContent = '';
    s3Error.classList.add('hidden');
  }
  if (s3Status) s3Status.textContent = 'Building, verifying and uploading backup…';
  try {
    const result = await api('/api/backup/create/s3', { method:'POST' });
    const backup = result.backup || {};
    if (s3Status) {
      s3Status.textContent = `Backup uploaded · ${formatBytes(backup.size)} · ${backup.bucket || 'bucket'}/${backup.prefix || ''}`;
    }
    await Promise.all([loadBackupStatus(), loadS3Status(), loadCloudRestoreProviders()]);
  } catch (error) {
    if (s3Status) s3Status.textContent = '';
    if (s3Error) {
      s3Error.textContent = error.message;
      s3Error.classList.remove('hidden');
    }
  } finally {
    s3BackupBtn.textContent = original;
    s3BackupBtn.disabled = !s3State?.configured;
  }
}

function updateBackupWeekdayVisibility() {
  if (backupScheduleWeekdayField) {
    backupScheduleWeekdayField.classList.toggle('hidden', backupScheduleFrequency?.value !== 'weekly');
  }
  updateBackupDestinationVisibility();
}

function setBackupScheduleControlsDisabled(disabled) {
  for (const element of [
    backupScheduleEnabled,
    backupScheduleDestinationType,
    backupScheduleDestination,
    backupScheduleFrequency,
    backupScheduleTime,
    backupScheduleWeekday,
    backupScheduleRetention,
    backupTestDestinationBtn,
    backupSaveScheduleBtn
  ]) {
    if (element) element.disabled = disabled === true;
  }
}

function renderBackupSchedule(schedule = {}) {
  if (backupScheduleEnabled) backupScheduleEnabled.checked = schedule.enabled === true;
  if (backupScheduleDestinationType) {
    backupScheduleDestinationType.value = ['google-drive','one-drive','s3'].includes(schedule.destinationType)
      ? schedule.destinationType
      : 'local';
  }
  if (backupScheduleDestination) backupScheduleDestination.value = schedule.destination || '';
  if (backupScheduleFrequency) backupScheduleFrequency.value = schedule.frequency === 'weekly' ? 'weekly' : 'daily';
  if (backupScheduleTime) backupScheduleTime.value = schedule.scheduleTime || '02:00';
  if (backupScheduleWeekday) backupScheduleWeekday.value = String(schedule.scheduleWeekday ?? 1);
  if (backupScheduleRetention) backupScheduleRetention.value = String(schedule.retentionCount || 14);
  updateBackupWeekdayVisibility();

  if (backupScheduleStatus) {
    const parts = [];
    if (schedule.running) parts.push('Scheduled backup is running.');
    if (schedule.catchUpPending && schedule.catchUpScheduledFor) {
      parts.push(`Missed backup catch-up pending for ${backupStatusTime(schedule.catchUpScheduledFor, '—')}.`);
    }
    if (schedule.nextRunAt) parts.push(`Next: ${backupStatusTime(schedule.nextRunAt, '—')}.`);
    if (schedule.lastAttemptAt) parts.push(`Last attempt: ${backupStatusTime(schedule.lastAttemptAt, '—')}.`);
    if (schedule.lastSuccess?.createdAt) parts.push(`Last success: ${backupStatusTime(schedule.lastSuccess.createdAt, '—')}.`);
    if (schedule.lastRetentionResult?.completedAt) {
      parts.push(`Retention: ${Number(schedule.lastRetentionResult.deleted || 0)} deleted, ${Number(schedule.lastRetentionResult.failed || 0)} failed.`);
    }
    backupScheduleStatus.textContent = parts.join(' ') || (schedule.enabled ? 'Schedule enabled.' : 'Schedule disabled.');
  }
  if (backupScheduleError) {
    backupScheduleError.textContent = schedule.lastError || '';
    backupScheduleError.classList.toggle('hidden', !schedule.lastError);
  }
}

function backupStatusItemsViewModel(payload) {
  const backup = payload?.backup || {};
  const last = backup.lastSuccessfulBackup || null;
  const schedule = backup.schedule || {};
  const destination = schedule.destinationType === 'google-drive'
    ? 'Google Drive'
    : schedule.destinationType === 'one-drive'
      ? 'Microsoft OneDrive (Experimental)'
      : schedule.destinationType === 's3'
        ? 'S3-compatible storage'
        : (schedule.destination || '—');
  return [
    { label:'Last successful backup', value:backupStatusTime(last) },
    { label:'Last backup file', value:String(last?.fileName || '—') },
    { label:'Last backup size', value:last?.size ? formatBytes(last.size) : '—' },
    { label:'Scheduled backups', value:schedule.enabled ? 'Enabled' : 'Not enabled' },
    { label:'Scheduled destination', value:String(destination) },
    { label:'Next scheduled backup', value:backupStatusTime(schedule.nextRunAt, '—') },
    { label:'Backup operation', value:backup.operation?.kind ? `${backup.operation.kind} backup running` : 'Idle' }
  ];
}

function renderBackupStatus(payload) {
  const backup = payload?.backup || {};
  const last = backup.lastSuccessfulBackup || null;
  const schedule = backup.schedule || {};
  backupUiStatusItems = backupStatusItemsViewModel(payload);
  if (window.__PFC_PREACT_BACKUP__) {
    publishBackupRecoveryUiState();
  } else if (backupStatusGrid) {
    backupStatusGrid.innerHTML = `
      <div><span>Last successful backup</span><strong>${escapeHtml(backupStatusTime(last))}</strong></div>
      <div><span>Last backup file</span><strong>${escapeHtml(last?.fileName || '—')}</strong></div>
      <div><span>Last backup size</span><strong>${escapeHtml(last?.size ? formatBytes(last.size) : '—')}</strong></div>
      <div><span>Scheduled backups</span><strong>${schedule.enabled ? 'Enabled' : 'Not enabled'}</strong></div>
      <div><span>Scheduled destination</span><strong>${escapeHtml(schedule.destinationType === 'google-drive'
        ? 'Google Drive'
        : (schedule.destinationType === 'one-drive'
            ? 'Microsoft OneDrive (Experimental)'
            : (schedule.destinationType === 's3' ? 'S3-compatible storage' : (schedule.destination || '—'))))}</strong></div>
      <div><span>Next scheduled backup</span><strong>${escapeHtml(backupStatusTime(schedule.nextRunAt, '—'))}</strong></div>
      <div><span>Backup operation</span><strong>${escapeHtml(backup.operation?.kind ? `${backup.operation.kind} backup running` : 'Idle')}</strong></div>
    `;
  }
  renderBackupSchedule(schedule);
  if (backupCreateBtn) backupCreateBtn.disabled = backup.manualBackupInProgress === true || Boolean(backup.operation);
  if (backup.lastError && backupError) {
    backupError.textContent = backup.lastError;
    backupError.classList.remove('hidden');
  }
}

async function loadBackupStatus() {
  if (backupError) {
    backupError.textContent = '';
    backupError.classList.add('hidden');
  }
  try {
    const result = await api('/api/backup/status');
    renderBackupStatus(result);
  } catch (error) {
    if (backupError) {
      backupError.textContent = error.message;
      backupError.classList.remove('hidden');
    }
  }
}

async function testScheduledBackupDestination() {
  const selectedDestinationType = backupScheduleDestinationType?.value || 'local';
  const destinationType = ['google-drive','one-drive','s3'].includes(selectedDestinationType)
    ? selectedDestinationType
    : 'local';
  const destination = backupScheduleDestination?.value?.trim() || '';
  if (destinationType === 'local' && !destination) {
    if (backupScheduleError) {
      backupScheduleError.textContent = 'Enter a destination folder to test.';
      backupScheduleError.classList.remove('hidden');
    }
    return;
  }
  if (backupTestDestinationBtn) backupTestDestinationBtn.disabled = true;
  if (backupScheduleError) {
    backupScheduleError.textContent = '';
    backupScheduleError.classList.add('hidden');
  }
  if (backupScheduleStatus) {
    backupScheduleStatus.textContent = destinationType === 'google-drive'
      ? 'Testing Google Drive connection…'
      : (destinationType === 'one-drive'
          ? 'Testing OneDrive connection…'
          : (destinationType === 's3' ? 'Testing S3-compatible storage…' : 'Testing destination write access…'));
  }
  try {
    await api('/api/backup/test-destination', {
      method:'POST',
      body:JSON.stringify({ destination, destinationType })
    });
    if (backupScheduleStatus) {
      backupScheduleStatus.textContent = destinationType === 'google-drive'
        ? 'Google Drive destination is available.'
        : (destinationType === 'one-drive'
            ? 'OneDrive destination is available.'
            : (destinationType === 's3' ? 'S3-compatible destination is available.' : 'Destination is writable.'));
    }
  } catch (error) {
    if (backupScheduleStatus) backupScheduleStatus.textContent = '';
    if (backupScheduleError) {
      backupScheduleError.textContent = error.message;
      backupScheduleError.classList.remove('hidden');
    }
  } finally {
    if (backupTestDestinationBtn) backupTestDestinationBtn.disabled = false;
  }
}

async function saveScheduledBackupSettings() {
  if (!backupSaveScheduleBtn) return;
  backupSaveScheduleBtn.disabled = true;
  if (backupScheduleError) {
    backupScheduleError.textContent = '';
    backupScheduleError.classList.add('hidden');
  }
  if (backupScheduleStatus) backupScheduleStatus.textContent = 'Saving schedule…';

  const retention = Number(backupScheduleRetention?.value || 14);
  if (!Number.isInteger(retention) || retention < 1 || retention > 365) {
    if (backupScheduleError) {
      backupScheduleError.textContent = 'Retention must be a whole number from 1 to 365.';
      backupScheduleError.classList.remove('hidden');
    }
    backupSaveScheduleBtn.disabled = false;
    return;
  }

  try {
    const result = await api('/api/backup/settings', {
      method:'PUT',
      body:JSON.stringify({
        enabled:backupScheduleEnabled?.checked === true,
        destinationType:['google-drive','one-drive','s3'].includes(backupScheduleDestinationType?.value)
          ? backupScheduleDestinationType.value
          : 'local',
        destination:backupScheduleDestination?.value?.trim() || null,
        frequency:backupScheduleFrequency?.value || 'daily',
        scheduleTime:backupScheduleTime?.value || '02:00',
        scheduleWeekday:Number(backupScheduleWeekday?.value ?? 1),
        retentionCount:retention
      })
    });
    renderBackupSchedule(result.schedule || {});
    if (backupScheduleStatus) {
      backupScheduleStatus.textContent = result.schedule?.enabled
        ? `Schedule saved. Next backup: ${backupStatusTime(result.schedule.nextRunAt, '—')}.`
        : 'Scheduled backups disabled.';
    }
    await loadBackupStatus();
  } catch (error) {
    if (backupScheduleStatus) backupScheduleStatus.textContent = '';
    if (backupScheduleError) {
      backupScheduleError.textContent = error.message;
      backupScheduleError.classList.remove('hidden');
    }
  } finally {
    backupSaveScheduleBtn.disabled = false;
  }
}

async function createManualBackup() {
  if (!backupCreateBtn) return;
  backupCreateBtn.disabled = true;
  const original = backupCreateBtn.textContent;
  backupCreateBtn.textContent = 'Creating…';
  if (backupActionStatus) backupActionStatus.textContent = 'Building and verifying backup…';
  if (backupError) {
    backupError.textContent = '';
    backupError.classList.add('hidden');
  }
  try {
    const result = await api('/api/backup/create', { method:'POST' });
    const backup = result.backup;
    if (!backup?.downloadUrl) throw new Error('Backup was created but no download was provided');
    const counts = backup.manifest?.counts || {};
    if (backupActionStatus) {
      backupActionStatus.textContent = `Backup verified · ${formatBytes(backup.size)} · ${counts.printers || 0} printer${Number(counts.printers || 0) === 1 ? '' : 's'} · ${counts.printLibrary || 0} library file${Number(counts.printLibrary || 0) === 1 ? '' : 's'}. Starting download…`;
    }
    const link = document.createElement('a');
    link.href = backup.downloadUrl;
    link.download = backup.fileName || '';
    document.body.append(link);
    link.click();
    link.remove();
    await loadBackupStatus();
  } catch (error) {
    if (backupActionStatus) backupActionStatus.textContent = '';
    if (backupError) {
      backupError.textContent = error.message;
      backupError.classList.remove('hidden');
    }
  } finally {
    backupCreateBtn.disabled = false;
    backupCreateBtn.textContent = original;
  }
}

let restoreCloudProviders = [];
let restoreCloudBackups = [];
let restoreInspectedSelection = null;

function clearRestoreInspection() {
  restoreInspectedSelection = null;
  if (restoreInspectStatus) restoreInspectStatus.textContent = '';
  if (restoreInspectError) {
    restoreInspectError.textContent = '';
    restoreInspectError.classList.add('hidden');
  }
  backupUiInspection = null;
  if (window.__PFC_PREACT_BACKUP__) publishBackupRecoveryUiState();
  if (restoreInspectionSummary) {
    if (!window.__PFC_PREACT_BACKUP__) restoreInspectionSummary.innerHTML = '';
    restoreInspectionSummary.classList.add('hidden');
  }
  if (restoreStageBtn) restoreStageBtn.disabled = true;
}

function currentRestoreSource() {
  return restoreSourceSelect?.value || 'local';
}

function selectedCloudRestoreBackup() {
  const id = restoreCloudBackupSelect?.value || '';
  return restoreCloudBackups.find((item) => item.id === id) || null;
}

function currentRestoreSelection() {
  const source = currentRestoreSource();
  if (source === 'local') {
    const file = restoreBackupFileInput?.files?.[0];
    if (!(file instanceof File) || !file.size) return null;
    return {
      source:'local',
      file,
      key:`local:${file.name}:${file.size}:${file.lastModified || 0}`,
      fileName:file.name,
      size:file.size
    };
  }
  const backup = selectedCloudRestoreBackup();
  if (!backup) return null;
  return {
    source,
    fileId:backup.id,
    key:`${source}:${backup.id}`,
    fileName:backup.name,
    size:Number(backup.size || 0),
    backup
  };
}

function updateRestoreSourceUi({ clear = true } = {}) {
  const source = currentRestoreSource();
  const cloud = source !== 'local';
  restoreLocalSource?.classList.toggle('hidden', cloud);
  restoreCloudSource?.classList.toggle('hidden', !cloud);
  if (clear) clearRestoreInspection();
  if (cloud) loadCloudRestoreBackups().catch(() => {});
}

async function loadCloudRestoreProviders() {
  try {
    const result = await api('/api/restore/cloud/providers');
    restoreCloudProviders = Array.isArray(result.providers) ? result.providers : [];
    const selected = currentRestoreSource();
    if (restoreSourceSelect) {
      restoreSourceSelect.innerHTML = '<option value="local">Local backup file</option>';
      for (const provider of restoreCloudProviders) {
        const option = document.createElement('option');
        option.value = provider.id;
        option.textContent = provider.connected
          ? provider.label
          : `${provider.label} (connect first)`;
        option.disabled = provider.connected !== true;
        restoreSourceSelect.appendChild(option);
      }
      const canRestoreSelection = selected === 'local'
        || restoreCloudProviders.some((provider) => provider.id === selected && provider.connected);
      restoreSourceSelect.value = canRestoreSelection ? selected : 'local';
    }
    updateRestoreSourceUi({ clear:false });
    return restoreCloudProviders;
  } catch (error) {
    if (restoreCloudStatus) restoreCloudStatus.textContent = `Cloud restore providers could not be loaded: ${error.message}`;
    return [];
  }
}

async function loadCloudRestoreBackups() {
  const providerId = currentRestoreSource();
  if (providerId === 'local') return [];
  if (restoreCloudRefreshBtn) restoreCloudRefreshBtn.disabled = true;
  if (restoreCloudStatus) restoreCloudStatus.textContent = 'Loading cloud backups…';
  try {
    const result = await api(`/api/restore/cloud/${encodeURIComponent(providerId)}/backups`);
    restoreCloudBackups = Array.isArray(result.backups) ? result.backups : [];
    if (restoreCloudBackupSelect) {
      const previous = restoreCloudBackupSelect.value;
      restoreCloudBackupSelect.innerHTML = '<option value="">Select a backup</option>';
      for (const backup of restoreCloudBackups) {
        const option = document.createElement('option');
        option.value = backup.id;
        const created = backup.appProperties?.createdAt || backup.createdTime || backup.modifiedTime;
        const source = backup.appProperties?.backupSource || 'backup';
        option.textContent = `${backupStatusTime(created, 'Unknown date')} · ${source} · ${formatBytes(backup.size)} · ${backup.name}`;
        restoreCloudBackupSelect.appendChild(option);
      }
      if (restoreCloudBackups.some((item) => item.id === previous)) restoreCloudBackupSelect.value = previous;
    }
    if (restoreCloudStatus) {
      restoreCloudStatus.textContent = restoreCloudBackups.length
        ? `${restoreCloudBackups.length} backup${restoreCloudBackups.length === 1 ? '' : 's'} available.`
        : 'No Print Farm Controller backups were found in this cloud destination.';
    }
    return restoreCloudBackups;
  } catch (error) {
    restoreCloudBackups = [];
    if (restoreCloudBackupSelect) restoreCloudBackupSelect.innerHTML = '<option value="">Select a backup</option>';
    if (restoreCloudStatus) restoreCloudStatus.textContent = error.message;
    return [];
  } finally {
    if (restoreCloudRefreshBtn) restoreCloudRefreshBtn.disabled = false;
  }
}

function restoreInspectionViewModel(inspection = {}) {
  const counts = inspection?.counts || {};
  const migrations = Array.isArray(inspection?.migrationsRequired) ? inspection.migrationsRequired : [];
  return {
    items:[
      { label:'Backup file', value:String(inspection.fileName || '—') },
      { label:'Created', value:backupStatusTime(inspection.createdAt, '—') },
      { label:'Source controller', value:`v${inspection.sourceControllerVersion || '—'}` },
      { label:'Backup format', value:`v${String(inspection.formatVersion || '—')}` },
      { label:'Archive size', value:formatBytes(inspection.archiveBytes) },
      { label:'Payload size', value:formatBytes(inspection.payloadBytes) },
      { label:'Printers', value:String(counts.printers ?? 0) },
      { label:'Print Library', value:`${String(counts.printLibrary ?? 0)} file${Number(counts.printLibrary || 0) === 1 ? '' : 's'}` },
      { label:'Unfinished queue', value:String(counts.queued ?? 0) },
      { label:'History', value:String(counts.history ?? 0) },
      { label:'Signed licence', value:inspection.licenseIncluded ? 'Included' : 'Not included' },
      { label:'Migration', value:migrations.length ? 'Required' : 'Not required' }
    ],
    warnings:Array.isArray(inspection?.warnings) ? inspection.warnings.map(String) : []
  };
}

function renderRestoreInspection(inspection) {
  if (!restoreInspectionSummary) return;
  const counts = inspection?.counts || {};
  const warnings = Array.isArray(inspection?.warnings) ? inspection.warnings : [];
  const migrations = Array.isArray(inspection?.migrationsRequired) ? inspection.migrationsRequired : [];
  backupUiInspection = restoreInspectionViewModel(inspection);
  if (window.__PFC_PREACT_BACKUP__) {
    publishBackupRecoveryUiState();
  } else {
    restoreInspectionSummary.innerHTML = `
      <div class="restore-valid-banner"><strong>Backup is valid</strong><span>Inspection completed without changing controller data.</span></div>
      <div class="restore-inspection-grid">
        <div><span>Backup file</span><strong>${escapeHtml(inspection.fileName || '—')}</strong></div>
        <div><span>Created</span><strong>${escapeHtml(backupStatusTime(inspection.createdAt, '—'))}</strong></div>
        <div><span>Source controller</span><strong>v${escapeHtml(inspection.sourceControllerVersion || '—')}</strong></div>
        <div><span>Backup format</span><strong>v${escapeHtml(String(inspection.formatVersion || '—'))}</strong></div>
        <div><span>Archive size</span><strong>${escapeHtml(formatBytes(inspection.archiveBytes))}</strong></div>
        <div><span>Payload size</span><strong>${escapeHtml(formatBytes(inspection.payloadBytes))}</strong></div>
        <div><span>Printers</span><strong>${escapeHtml(String(counts.printers ?? 0))}</strong></div>
        <div><span>Print Library</span><strong>${escapeHtml(String(counts.printLibrary ?? 0))} file${Number(counts.printLibrary || 0) === 1 ? '' : 's'}</strong></div>
        <div><span>Unfinished queue</span><strong>${escapeHtml(String(counts.queued ?? 0))}</strong></div>
        <div><span>History</span><strong>${escapeHtml(String(counts.history ?? 0))}</strong></div>
        <div><span>Signed licence</span><strong>${inspection.licenseIncluded ? 'Included' : 'Not included'}</strong></div>
        <div><span>Migration</span><strong>${migrations.length ? 'Required' : 'Not required'}</strong></div>
      </div>
      ${warnings.length ? `<div class="restore-warning-list"><strong>Restore notices</strong><ul>${warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join('')}</ul></div>` : ''}
      <div class="field-help">The backup has passed inspection. Choose Restore backup to stage it for activation on the next controller restart.</div>
    `;
  }
  restoreInspectionSummary.classList.remove('hidden');
  if (restoreStageBtn) restoreStageBtn.disabled = false;
}

async function inspectRestoreFile() {
  const selection = currentRestoreSelection();
  if (!selection) {
    clearRestoreInspection();
    if (restoreInspectError) {
      restoreInspectError.textContent = currentRestoreSource() === 'local'
        ? 'Choose a .pfcbackup file to inspect.'
        : 'Choose a cloud backup to inspect.';
      restoreInspectError.classList.remove('hidden');
    }
    return;
  }
  if (!/\.pfcbackup$/i.test(selection.fileName)) {
    clearRestoreInspection();
    if (restoreInspectError) {
      restoreInspectError.textContent = 'Choose a .pfcbackup file.';
      restoreInspectError.classList.remove('hidden');
    }
    return;
  }
  if (selection.size > (4 * 1024 * 1024 * 1024) - 1) {
    clearRestoreInspection();
    if (restoreInspectError) {
      restoreInspectError.textContent = 'Backup file exceeds the supported restore size limit.';
      restoreInspectError.classList.remove('hidden');
    }
    return;
  }

  clearRestoreInspection();
  const original = restoreInspectBtn?.textContent || 'Inspect backup';
  if (restoreInspectBtn) {
    restoreInspectBtn.disabled = true;
    restoreInspectBtn.textContent = 'Inspecting…';
  }
  if (restoreSourceSelect) restoreSourceSelect.disabled = true;
  if (restoreBackupFileInput) restoreBackupFileInput.disabled = true;
  if (restoreCloudBackupSelect) restoreCloudBackupSelect.disabled = true;
  if (restoreCloudRefreshBtn) restoreCloudRefreshBtn.disabled = true;
  if (restoreInspectStatus) {
    restoreInspectStatus.textContent = selection.source === 'local'
      ? 'Uploading and validating backup…'
      : 'Downloading and validating cloud backup…';
  }

  try {
    let payload;
    if (selection.source === 'local') {
      const response = await fetch('/api/restore/inspect', {
        method:'POST',
        headers:{
          'x-file-name':encodeURIComponent(selection.file.name),
          'content-type':'application/octet-stream'
        },
        body:selection.file
      });
      payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `Restore inspection failed (${response.status})`);
    } else {
      payload = await api(`/api/restore/cloud/${encodeURIComponent(selection.source)}/inspect`, {
        method:'POST',
        body:JSON.stringify({ fileId:selection.fileId })
      });
    }
    if (!payload.inspection?.valid) throw new Error('Backup inspection did not return a valid result');
    restoreInspectedSelection = selection.key;
    renderRestoreInspection(payload.inspection);
    if (restoreInspectStatus) restoreInspectStatus.textContent = 'Backup inspection passed.';
  } catch (error) {
    restoreInspectedSelection = null;
    if (restoreInspectStatus) restoreInspectStatus.textContent = '';
    if (restoreInspectError) {
      restoreInspectError.textContent = error.message;
      restoreInspectError.classList.remove('hidden');
    }
  } finally {
    if (restoreSourceSelect) restoreSourceSelect.disabled = false;
    if (restoreBackupFileInput) restoreBackupFileInput.disabled = false;
    if (restoreCloudBackupSelect) restoreCloudBackupSelect.disabled = false;
    if (restoreCloudRefreshBtn) restoreCloudRefreshBtn.disabled = false;
    if (restoreInspectBtn) {
      restoreInspectBtn.disabled = false;
      restoreInspectBtn.textContent = original;
    }
  }
}

function setRestorePendingUi(restore = {}) {
  const pending = restore?.pending === true || restore?.staged === true;
  if (restoreSourceSelect) restoreSourceSelect.disabled = pending;
  if (restoreBackupFileInput) restoreBackupFileInput.disabled = pending;
  if (restoreCloudBackupSelect) restoreCloudBackupSelect.disabled = pending;
  if (restoreCloudRefreshBtn) restoreCloudRefreshBtn.disabled = pending;
  if (restoreInspectBtn) restoreInspectBtn.disabled = pending;
  if (restoreStageBtn) restoreStageBtn.disabled = true;
  if (restoreCancelStageBtn) restoreCancelStageBtn.classList.toggle('hidden', !pending);
  if (backupCreateBtn) backupCreateBtn.disabled = pending;
  setBackupScheduleControlsDisabled(pending);
  if (restoreInspectStatus && pending) {
    const fileName = restore.fileName ? ` ${restore.fileName}` : '';
    restoreInspectStatus.textContent = `Restore staged${fileName}. Restart Print Farm Controller to activate it. Controller changes are blocked until restart or cancellation.`;
  }
}

async function loadRestoreStatus() {
  try {
    const payload = await api('/api/restore/status');
    if (payload?.restore?.pending) {
      setRestorePendingUi(payload.restore);
    } else if (payload?.restore?.recentlyRestored && restoreInspectStatus) {
      restoreInspectStatus.textContent = `Last restore activated successfully. The pre-restore rollback snapshot is retained until ${backupStatusTime(payload.restore.rollbackRetainUntil, 'the recovery window expires')}.`;
    }
    return payload?.restore || null;
  } catch (error) {
    if (restoreInspectError) {
      restoreInspectError.textContent = error.message;
      restoreInspectError.classList.remove('hidden');
    }
    return null;
  }
}

async function stageRestoreFile() {
  const selection = currentRestoreSelection();
  if (!selection || selection.key !== restoreInspectedSelection) {
    if (restoreInspectError) {
      restoreInspectError.textContent = 'Inspect the currently selected backup before restoring it.';
      restoreInspectError.classList.remove('hidden');
    }
    if (restoreStageBtn) restoreStageBtn.disabled = true;
    return;
  }
  if (!confirm('Stage this backup for restore?\\n\\nThe current controller data will not be replaced until Print Farm Controller is restarted. After staging, controller changes are blocked until you restart or cancel the staged restore. Unfinished queue jobs will be restored on recovery hold and will not auto-start.')) return;

  const original = restoreStageBtn?.textContent || 'Restore backup';
  if (restoreStageBtn) {
    restoreStageBtn.disabled = true;
    restoreStageBtn.textContent = 'Staging…';
  }
  if (restoreInspectBtn) restoreInspectBtn.disabled = true;
  if (restoreSourceSelect) restoreSourceSelect.disabled = true;
  if (restoreBackupFileInput) restoreBackupFileInput.disabled = true;
  if (restoreCloudBackupSelect) restoreCloudBackupSelect.disabled = true;
  if (restoreCloudRefreshBtn) restoreCloudRefreshBtn.disabled = true;
  if (restoreInspectError) {
    restoreInspectError.textContent = '';
    restoreInspectError.classList.add('hidden');
  }
  if (restoreInspectStatus) {
    restoreInspectStatus.textContent = selection.source === 'local'
      ? 'Revalidating and staging restore…'
      : 'Downloading, revalidating and staging cloud restore…';
  }

  try {
    let payload;
    if (selection.source === 'local') {
      const response = await fetch('/api/restore/stage', {
        method:'POST',
        headers:{
          'x-file-name':encodeURIComponent(selection.file.name),
          'content-type':'application/octet-stream'
        },
        body:selection.file
      });
      payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `Restore staging failed (${response.status})`);
    } else {
      payload = await api(`/api/restore/cloud/${encodeURIComponent(selection.source)}/stage`, {
        method:'POST',
        body:JSON.stringify({ fileId:selection.fileId })
      });
    }
    if (!payload.restore?.staged) throw new Error('Restore staging did not complete');
    setRestorePendingUi(payload.restore);
    if (restoreInspectionSummary) {
      restoreInspectionSummary.innerHTML = `
        <div class="restore-staged-banner">
          <strong>Restore staged — restart required</strong>
          <span>The backup is ready to activate. Close and restart Print Farm Controller. If restored startup fails, the previous controller data is rolled back automatically.</span>
        </div>
      `;
      restoreInspectionSummary.classList.remove('hidden');
    }
  } catch (error) {
    if (restoreSourceSelect) restoreSourceSelect.disabled = false;
    if (restoreBackupFileInput) restoreBackupFileInput.disabled = false;
    if (restoreCloudBackupSelect) restoreCloudBackupSelect.disabled = false;
    if (restoreCloudRefreshBtn) restoreCloudRefreshBtn.disabled = false;
    if (restoreInspectBtn) restoreInspectBtn.disabled = false;
    if (restoreStageBtn) restoreStageBtn.disabled = false;
    if (restoreInspectStatus) restoreInspectStatus.textContent = '';
    if (restoreInspectError) {
      restoreInspectError.textContent = error.message;
      restoreInspectError.classList.remove('hidden');
    }
  } finally {
    if (restoreStageBtn) restoreStageBtn.textContent = original;
  }
}

async function cancelStagedRestoreUi() {
  if (!confirm('Cancel the staged restore?\\n\\nThe current controller data will remain unchanged.')) return;
  if (restoreCancelStageBtn) restoreCancelStageBtn.disabled = true;
  try {
    const result = await api('/api/restore/stage', { method:'DELETE' });
    if (!result?.restore?.cancelled) throw new Error('No staged restore was cancelled');
    if (restoreSourceSelect) restoreSourceSelect.disabled = false;
    if (restoreBackupFileInput) {
      restoreBackupFileInput.disabled = false;
      restoreBackupFileInput.value = '';
    }
    if (restoreCloudBackupSelect) restoreCloudBackupSelect.disabled = false;
    if (restoreCloudRefreshBtn) restoreCloudRefreshBtn.disabled = false;
    if (restoreInspectBtn) restoreInspectBtn.disabled = false;
    if (restoreStageBtn) restoreStageBtn.disabled = true;
    if (restoreCancelStageBtn) restoreCancelStageBtn.classList.add('hidden');
    if (backupCreateBtn) backupCreateBtn.disabled = false;
    setBackupScheduleControlsDisabled(false);
    clearRestoreInspection();
    if (restoreInspectStatus) restoreInspectStatus.textContent = 'Staged restore cancelled. Current controller data is unchanged.';
  } catch (error) {
    if (restoreInspectError) {
      restoreInspectError.textContent = error.message;
      restoreInspectError.classList.remove('hidden');
    }
  } finally {
    if (restoreCancelStageBtn) restoreCancelStageBtn.disabled = false;
  }
}

function licenseNoticeViewModel(license = {}) {
  const show = Boolean(license?.enforcementEnabled && license?.overLimit);
  if (!show) return { visible:false, title:'', message:'', countText:'' };
  const remaining = Number(license.slotsRemaining || 0);
  return {
    visible:true,
    title:`${license.label || 'Licence'} printer limit`,
    message:`${license.configuredPhysicalPrinters} physical printers are configured; this edition allows ${license.maxPrinters}. Choose the printers that may receive new controller commands.`,
    countText:`${license.activePhysicalPrinters} / ${license.maxPrinters} selected${remaining ? ` · ${remaining} slot${remaining === 1 ? '' : 's'} free` : ''}`
  };
}

function publishLicenseNoticeState(license = licenseState || {}) {
  if (!window.__PFC_PREACT_LICENSE_NOTICE__) return;
  const detail = licenseNoticeViewModel(license);
  window.__PFC_LICENSE_NOTICE_STATE__ = detail;
  window.dispatchEvent(new CustomEvent('pfc:license-notice-state', { detail }));
}

function setControllerLicense(license) {
  licenseState = license || null;
  if (controllerEditionEl && license?.label) {
    const usage = license.maxPrinters != null && Number.isFinite(Number(license.activePhysicalPrinters))
      ? ` · ${license.activePhysicalPrinters}/${license.maxPrinters} active`
      : '';
    controllerEditionEl.textContent = `${license.label}${usage}`;
    controllerEditionEl.title = license.enforcementEnabled
      ? 'Licence enforcement enabled'
      : 'Development edition: licence limits are not enforced';
  }

  if (licenseDialog?.open) renderLicenseDialog();
  if (!licenseNoticeEl) return;
  const notice = licenseNoticeViewModel(license || {});
  licenseNoticeEl.classList.toggle('hidden', !notice.visible);
  if (window.__PFC_PREACT_LICENSE_NOTICE__) {
    publishLicenseNoticeState(license || {});
    return;
  }
  if (!notice.visible) {
    licenseNoticeEl.innerHTML = '';
    return;
  }

  licenseNoticeEl.innerHTML = `<div><strong>${escapeHtml(notice.title)}</strong><span>${escapeHtml(notice.message)}</span></div><span class="license-notice-count">${escapeHtml(notice.countText)}</span>`;
}

function setLiveState(state) {
  const label = state === 'live' ? 'Live' : state === 'offline' ? 'Reconnecting' : 'Connecting';
  liveIndicator.className = `live-indicator ${state}`;
  liveIndicator.querySelector('span').textContent = label;
}

const CANCELLED_PRINTER_STATES = new Set(['cancel', 'cancelled', 'canceled', 'stopped']);

function rawStateName(printer) {
  return printer.online ? String(printer.status?.status || 'unknown') : 'offline';
}

function stateName(printer) {
  const raw = rawStateName(printer);
  if (
    printer.online
    && printer.adapterType === 'flashforge-ad5m'
    && CANCELLED_PRINTER_STATES.has(raw.toLowerCase())
  ) {
    return queueBedClearance(printer.id) ? 'cancelled' : 'ready';
  }
  return raw;
}

function queueBedClearance(printerId) {
  return (Array.isArray(queueState?.bedClearance) ? queueState.bedClearance : []).find((item) => item.printerId === printerId) || null;
}

async function confirmBedCleared(printerId, printerName) {
  if (!confirm(`Confirm the build plate on ${printerName || 'this printer'} is clear?\n\nThe next queued job may start immediately.`)) return false;
  const result = await api(`/api/queue/bed-clearance/${encodeURIComponent(printerId)}`, { method:'POST' });
  queueState = result.queue || queueState;
  reconcileFleet();
  renderPrintQueue();
  showUiToast('Queue clearance accepted. The next eligible job may start.', {
    title:printerName || 'Bed cleared',
    tone:'success'
  });
  return true;
}

function isPrinterPrinting(printer) {
  return printerIsPrinting(printer);
}

function printerNeedsAttention(printer) {
  return dashboardPrinterNeedsAttention(printer, queueBedClearance(printer?.id));
}

function printerMaintenanceState(printer) {
  const state = String(printer?.maintenance?.state || 'none').toLowerCase();
  return ['due', 'due_soon', 'current'].includes(state) ? state : 'none';
}

function printerHasMaintenanceAlert(printer) {
  return ['due', 'due_soon'].includes(printerMaintenanceState(printer));
}

function maintenanceStatusText(printer) {
  const maintenance = printer?.maintenance || {};
  const state = printerMaintenanceState(printer);
  const due = Number(maintenance.due || 0);
  const dueSoon = Number(maintenance.dueSoon || 0);
  const total = Number(maintenance.total || 0);
  if (state === 'due') {
    const parts = [];
    if (due) parts.push(`${due} due`);
    if (dueSoon) parts.push(`${dueSoon} due soon`);
    return `Maintenance: ${parts.join(' · ') || 'due'}`;
  }
  if (state === 'due_soon') return `Maintenance: ${dueSoon || 1} due soon`;
  if (state === 'current') return `Maintenance current · ${total} task${total === 1 ? '' : 's'}`;
  return 'Maintenance tracking not configured';
}

function maintenanceIconSvg() {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5 5L3 18l3 3 6.7-6.7a4 4 0 0 0 5-5l-2.4 2.4-3-3 2.4-2.4Z"></path></svg>';
}

function maintenanceIconMarkup(printer, extraClass = '', interactive = false) {
  const state = printerMaintenanceState(printer);
  const text = maintenanceStatusText(printer);
  const classes = `maintenance-status-icon${interactive ? ' maintenance-status-icon-button' : ''}${extraClass ? ` ${extraClass}` : ''}`;
  if (interactive) {
    const actionText = `Open maintenance for ${printer.name}. ${text}`;
    return `<button type="button" class="${classes}" data-maintenance-status-icon data-maintenance-open-printer="${escapeHtml(printer.id)}" data-state="${escapeHtml(state)}" aria-label="${escapeHtml(actionText)}" title="${escapeHtml(actionText)}">${maintenanceIconSvg()}</button>`;
  }
  return `<span class="${classes}" data-maintenance-status-icon data-state="${escapeHtml(state)}" role="img" aria-label="${escapeHtml(text)}" title="${escapeHtml(text)}">${maintenanceIconSvg()}</span>`;
}

function updateMaintenanceIcon(root, printer) {
  const icon = root?.querySelector?.('[data-maintenance-status-icon]');
  if (!icon) return;
  const state = printerMaintenanceState(printer);
  const text = maintenanceStatusText(printer);
  icon.dataset.state = state;
  const actionText = icon.hasAttribute('data-maintenance-open-printer')
    ? `Open maintenance for ${printer.name}. ${text}`
    : text;
  icon.setAttribute('aria-label', actionText);
  icon.title = actionText;
}

function setAlertsSummary(summary = {}) {
  alertsSummaryState = {
    unreadCount:Math.max(0, Number(summary?.unreadCount || 0)),
    attentionUnreadCount:Math.max(0, Number(summary?.attentionUnreadCount || 0)),
    attentionPrinterIds:Array.isArray(summary?.attentionPrinterIds) ? summary.attentionPrinterIds : [],
    attentionPrinterTimes:summary?.attentionPrinterTimes || {},
    recent:Array.isArray(summary?.recent) ? summary.recent : []
  };
  if (alertsBtn && alertsButtonCount) {
    const attentionUnread = alertsSummaryState.attentionUnreadCount;
    alertsButtonCount.textContent = attentionUnread > 99 ? '99+' : String(attentionUnread);
    alertsButtonCount.classList.toggle('hidden', attentionUnread === 0);
    alertsBtn.classList.toggle('hidden', attentionUnread === 0);
    alertsBtn.classList.toggle('has-alerts', attentionUnread > 0);
    const attentionUnreadRecent = alertsSummaryState.recent.filter((alert) => {
      if (alert?.readAt) return false;
      if (!['warning', 'critical'].includes(String(alert?.severity || '').toLowerCase())) return false;
      return !String(alert?.type || '').toLowerCase().startsWith('maintenance.');
    });
    const severity = attentionUnreadRecent.some((alert) => alert?.severity === 'critical')
      ? 'critical'
      : attentionUnreadRecent.some((alert) => alert?.severity === 'warning')
        ? 'warning'
        : 'none';
    alertsBtn.dataset.state = severity;
    alertsBtn.setAttribute('aria-label', attentionUnread
      ? `Open farm alerts. ${attentionUnread} alert${attentionUnread === 1 ? '' : 's'} need attention.`
      : 'No operational alerts need attention.');
    alertsBtn.title = attentionUnread
      ? `${attentionUnread} farm alert${attentionUnread === 1 ? '' : 's'} need attention`
      : 'No operational alerts need attention';
  }
  window.dispatchEvent(new CustomEvent('pfc-alerts-live', { detail:structuredClone(alertsSummaryState) }));
}

function renderMaintenanceAlert() {
  if (!maintenanceAlertBtn || !maintenanceAlertCount) return;
  const alerts = dashboardScopedFleet().filter(printerHasMaintenanceAlert);
  const duePrinters = alerts.filter((printer) => printerMaintenanceState(printer) === 'due').length;
  const dueSoonPrinters = alerts.length - duePrinters;
  if (dashboardFilter === 'maintenance' && alerts.length === 0) dashboardFilter = 'all';
  maintenanceAlertBtn.classList.toggle('hidden', alerts.length === 0);
  maintenanceAlertBtn.classList.toggle('active', dashboardFilter === 'maintenance');
  maintenanceAlertBtn.dataset.state = duePrinters > 0 ? 'due' : 'due_soon';
  maintenanceAlertBtn.setAttribute('aria-pressed', dashboardFilter === 'maintenance' ? 'true' : 'false');
  maintenanceAlertCount.textContent = String(alerts.length);
  const parts = [];
  if (duePrinters) parts.push(`${duePrinters} due`);
  if (dueSoonPrinters) parts.push(`${dueSoonPrinters} approaching`);
  const description = alerts.length
    ? `${alerts.length} printer${alerts.length === 1 ? '' : 's'} with maintenance alerts · ${parts.join(' · ')}`
    : 'No maintenance alerts';
  maintenanceAlertBtn.setAttribute('aria-label', `${description}. Filter dashboard.`);
  maintenanceAlertBtn.title = description;
}

function matchesDashboardGroup(printer, groupId = dashboardGroupId) {
  if (!groupId) return true;
  const group = (printerGroupsState.groups || []).find((item) => item.id === groupId);
  return Boolean(group?.printerIds?.includes(String(printer?.id || '')));
}

function dashboardScopedFleet() {
  return fleet.filter((printer) => matchesDashboardGroup(printer));
}

function populateDashboardGroupFilterOptions() {
  const groups = [...(printerGroupsState.groups || [])]
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  if (dashboardGroupId && !groups.some((group) => group.id === dashboardGroupId)) dashboardGroupId = '';
  if (window.__PFC_PREACT_DASHBOARD__) {
    publishDashboardUiState();
    return;
  }
  if (!dashboardGroupFilter || !dashboardGroupFilterBar) return;
  dashboardGroupFilter.innerHTML = '<option value="">All printers</option>'
    + groups.map((group) =>
      `<option value="${escapeHtml(group.id)}">${escapeHtml(group.name)} (${Number(group.printerIds?.length || 0)})</option>`
    ).join('');
  dashboardGroupFilter.value = dashboardGroupId;
  dashboardGroupFilterBar.classList.toggle('hidden', groups.length === 0);
}

function matchesDashboardFilter(printer, filter = dashboardFilter) {
  if (filter === 'online') return printer?.online === true;
  if (filter === 'printing') return isPrinterPrinting(printer);
  if (filter === 'attention') return printerNeedsAttention(printer);
  if (filter === 'maintenance') return printerHasMaintenanceAlert(printer);
  return true;
}

function publishDashboardUiState() {
  const scopedFleet = dashboardScopedFleet();
  const detail = {
    counts:{
      all:scopedFleet.length,
      online:scopedFleet.filter((printer) => printer.online).length,
      printing:scopedFleet.filter(isPrinterPrinting).length,
      attention:scopedFleet.filter(printerNeedsAttention).length
    },
    history:dashboardHistory?.groupId === dashboardGroupId ? dashboardHistory.data : null,
    activeFilter:dashboardFilter,
    groups:[...(printerGroupsState.groups || [])]
      .sort((a, b) => String(a.name).localeCompare(String(b.name)))
      .map((group) => ({
        id:String(group.id || ''),
        name:String(group.name || ''),
        printerCount:Number(group.printerIds?.length || 0)
      })),
    groupId:dashboardGroupId,
    viewMode:dashboardViewMode,
    farmOperationsEnabled:selectionMode,
    farmOperationsBusy:batchBusy
  };
  window.__PFC_DASHBOARD_STATE__ = detail;
  window.dispatchEvent(new CustomEvent('pfc:dashboard-state', { detail }));
}

function dashboardSummaryIconSvg(name) {
  const icons = {
    printer:'<rect x="4" y="8" width="16" height="9" rx="2"/><path d="M7 8V4h10v4M7 17v3h10v-3M16.5 12.5h.01"/>',
    connected:'<path d="M3 8.5a13 13 0 0 1 18 0M6.5 12a8 8 0 0 1 11 0M9 16l2.5 2.5L16 14"/>',
    printing:'<path d="M8 5.5v13l11-6.5z"/>',
    warning:'<path d="M12 3 22 20H2zM12 9v5M12 17.5h.01"/>',
    queued:'<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    oldest:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    clearance:'<path d="M8 12V5h8v7M5 13h14l2.5 6h-19zM8 16h8"/>',
    check:'<circle cx="12" cy="12" r="9"/><path d="M7.5 12.5 10.5 15.5 16.5 9"/>'
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"
      focusable="false" aria-hidden="true">${icons[name] || icons.printer}</svg>`;
}

function renderSummary() {
  renderMaintenanceAlert();
  renderDashboardProductionQueue();
  const scopedFleet = dashboardScopedFleet();
  const items = [
    ['all', scopedFleet.length],
    ['online', scopedFleet.filter((printer) => printer.online).length],
    ['printing', scopedFleet.filter(isPrinterPrinting).length],
    ['attention', scopedFleet.filter(printerNeedsAttention).length]
  ];

  if (window.__PFC_PREACT_DASHBOARD__) {
    publishDashboardUiState();
    return;
  }

  // Keep the filter button DOM nodes stable during live SSE refreshes. Replacing
  // them between pointerdown and click can cause the browser to drop the click.
  // This mirrors the same stability rule used for printer cards/open buttons.
  const expectedFilters = new Set(items.map(([filter]) => filter));
  const existingButtons = [...summaryEl.querySelectorAll('[data-dashboard-filter]')];
  const structureValid = existingButtons.length === items.length
    && existingButtons.every((button) => expectedFilters.has(button.dataset.dashboardFilter));

  if (!structureValid) {
    renderedDashboardHistory = undefined;
    summaryEl.innerHTML = items.map(([filter]) =>
      `<button type="button" class="summary-card ui-stat-card dashboard-summary-kpi" data-tone="neutral" data-dashboard-filter="${filter}" aria-pressed="false">
        <span class="dashboard-stat-gauge dashboard-stat-gauge-neutral" aria-hidden="true"><span class="dashboard-stat-icon"></span></span>
        <span class="dashboard-stat-body"><span class="summary-card-label"><span class="subtle"></span></span>
          <b></b><span class="dashboard-stat-detail"></span>
          <span class="dashboard-stat-meter hidden" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></span>
          <span class="dashboard-stat-accent" aria-hidden="true"></span></span>
        ${filter === 'all' ? '' : '<span class="dashboard-stat-trend"></span>'}</button>`
    ).join('');
  }
  const allCount = new Map(items).get('all') || 0;
  const detailByFilter = {all:'Configured in this view',online:'Connected printers',
    printing:'Currently printing',attention:'Requires a closer look'};
  // Keep button roots stable across SSE updates to avoid swallowed clicks.
  for (const [filter, value] of items) {
    const button = summaryEl.querySelector(`[data-dashboard-filter="${filter}"]`);
    if (!button) continue;
    const active = dashboardFilter === filter;
    const percent = filter === 'all' || allCount === 0 ? null
      : Math.round(Math.min(100,Math.max(0,value * 100 / allCount)) * 10) / 10;
    const tone = filter === 'attention' && value === 0 && allCount > 0 ? 'success'
      : ({all:'neutral',online:'success',printing:'working',attention:'warning'})[filter];
    const name = filter === 'all' ? 'printer' : filter === 'online' ? 'connected'
      : filter === 'printing' ? 'printing' : tone === 'success' ? 'check' : 'warning';
    button.classList.toggle('active', active);
    button.dataset.tone = tone;
    button.setAttribute('aria-pressed', String(active));
    const label = button.querySelector('.subtle');
    const count = button.querySelector('.dashboard-stat-body > b');
    const detail = button.querySelector('.dashboard-stat-detail');
    if (label) label.textContent = DASHBOARD_FILTER_LABELS[filter];
    if (count) count.textContent = String(value);
    if (detail) detail.textContent = detailByFilter[filter];
    const gauge = button.querySelector('.dashboard-stat-gauge');
    gauge?.classList.toggle('dashboard-stat-gauge-neutral',percent == null);
    if (gauge) gauge.style.setProperty('--dashboard-stat-angle',`${percent == null ? 0 : percent * 3.6}deg`);
    const icon = button.querySelector('.dashboard-stat-icon');
    if (icon && icon.dataset.name !== name) {
      icon.innerHTML = dashboardSummaryIconSvg(name);
      icon.dataset.name = name;
    }
    const meter = button.querySelector('.dashboard-stat-meter');
    const accent = button.querySelector('.dashboard-stat-accent');
    meter?.classList.toggle('hidden',percent == null);
    accent?.classList.toggle('hidden',percent != null);
    if (meter && percent != null) {
      meter.setAttribute('aria-label',`${DASHBOARD_FILTER_LABELS[filter]}: percentage of all printers in the selected group`);
      meter.setAttribute('aria-valuenow',String(percent));
      const fill = meter.querySelector('span');
      if (fill) fill.style.width = `${percent}%`;
    }
  }
  renderDashboardHistory();
}

function renderDashboardHistory() {
  if (window.__PFC_PREACT_DASHBOARD__) {
    publishDashboardUiState();
    return;
  }
  const history = dashboardHistory?.groupId === dashboardGroupId ? dashboardHistory.data : null;
  if (renderedDashboardHistory === history) return;
  renderedDashboardHistory = history;
  for (const container of summaryEl.querySelectorAll('.dashboard-stat-trend')) {
    const trend = dashboardTrend(history, container.parentElement.dataset.dashboardFilter);
    const markup = trend
      ? `<svg viewBox="0 0 96 38" role="img" aria-label="${trend.description}" focusable="false">
          <path d="${trend.line}"></path>
          ${trend.dots.map(({x,y}) => `<circle cx="${x}" cy="${y}" r="1.7"></circle>`).join('')}
        </svg><span aria-hidden="true">Last 24 h</span>`
      : '';
    container.innerHTML = markup;
  }
}

async function loadDashboardHistory() {
  if (activeRoute !== '/') return;
  const groupId = dashboardGroupId;
  dashboardHistoryRequest?.abort();
  const request = new AbortController();
  dashboardHistoryRequest = request;
  try {
    const search = groupId ? '?' + new URLSearchParams({groupId}) : '';
    const data = await api('/api/fleet/history' + search, {signal:request.signal});
    if (request.signal.aborted || groupId !== dashboardGroupId) return;
    dashboardHistory = {groupId, data};
    renderDashboardHistory();
  } catch {
    // Live tile counts remain available if history cannot be fetched.
  } finally {
    if (dashboardHistoryRequest === request) dashboardHistoryRequest = null;
  }
}

function renderDashboardProductionQueue() {
  const group = printerGroupsState.groups?.find(item => item.id === dashboardGroupId);
  const printerIds = dashboardScopedFleet().map(printer => printer.id);
  const { pending, oldest, oldestTime, oldestBedTime, beds, blocked } = productionQueueSnapshot(queueState, group, printerIds);
  const age = time => {
    if (!Number.isFinite(time)) return '—';
    const seconds = (Date.now() - time) / 1000;
    return seconds < 60 ? '<1 min' : formatDuration(seconds);
  };
  const reason = blocked[0]?.waitingReason;
  const metrics = {
    queued:[pending.length, 'Includes jobs in review'],
    oldest:[age(oldestTime), oldest?.fileName],
    blocked:[blocked.length, reason && (blocked.every(job => job.waitingReason === reason) ? reason : 'Multiple reasons')],
    clearance:[beds.length, Number.isFinite(oldestBedTime) ? `Longest wait ${age(oldestBedTime)}` : '']
  };
  for (const link of dashboardProductionQueue.querySelectorAll('[data-production-queue-view]')) {
    const view = link.dataset.productionQueueView;
    const [value, detail = ''] = metrics[view];
    const valueElement = link.querySelector('b');
    const detailElement = link.querySelector('.dashboard-stat-detail');
    const icon = link.querySelector('.dashboard-stat-icon');
    if (!icon.firstElementChild) icon.innerHTML = dashboardSummaryIconSvg(view === 'blocked' ? 'warning' : view);
    if (valueElement.textContent !== String(value)) valueElement.textContent = value;
    if (detailElement.textContent !== detail) detailElement.textContent = detail;
    detailElement.title = detail;
    link.href = `/queue${productionQueueSearch(view, dashboardGroupId)}`;
  }
  for (const [view, count, total, description, empty] of [
    ['blocked', blocked.length, pending.length, 'queued jobs blocked', 'No queued jobs'],
    ['clearance', beds.length, printerIds.length, 'printers with beds to clear', 'No printers']
  ]) {
    const meter = dashboardProductionQueue.querySelector(`[data-production-queue-view="${view}"] .dashboard-stat-meter`);
    const percent = total ? Math.round(count * 1000 / total) / 10 : 0;
    const share = total ? `${count} of ${total} ${description} (${percent}%)` : empty;
    meter.setAttribute('aria-valuenow', String(percent));
    meter.setAttribute('aria-valuetext', share);
    meter.title = share;
    meter.firstElementChild.style.width = `${percent}%`;
    if (view === 'clearance') {
      meter.closest('.dashboard-summary-kpi').querySelector('.dashboard-stat-gauge')
        .style.setProperty('--dashboard-stat-angle', `${percent * 3.6}deg`);
    }
  }
}

dashboardProductionQueue.addEventListener('click', event => {
  const link = event.target.closest('[data-production-queue-view]');
  if (!link || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  navigateController('/queue', { queueView:link.dataset.productionQueueView, groupId:dashboardGroupId });
});

setInterval(() => {
  if (activeRoute === '/' && !document.hidden) renderDashboardProductionQueue();
}, 30_000);

function applyDashboardFilter() {
  const visible = fleet.filter((printer) => matchesDashboardGroup(printer) && matchesDashboardFilter(printer)).length;
  fleetEl.classList.toggle('filtered', dashboardFilter !== 'all' || Boolean(dashboardGroupId));
  fleetFilterEmptyEl?.classList.toggle('hidden', fleet.length === 0 || visible > 0);
  fleetTableHeader?.classList.toggle('hidden', dashboardViewMode !== 'table' || visible === 0);

  if (window.__PFC_PREACT_FLEET__) {
    updateDashboardTableSortHeader();
    publishDashboardPrinterState();
    return;
  }

  for (const card of fleetEl.querySelectorAll('[data-printer-card]')) {
    const printer = fleet.find((item) => item.id === card.dataset.printerCard);
    const show = Boolean(printer && matchesDashboardGroup(printer) && matchesDashboardFilter(printer));
    card.classList.toggle('hidden', !show);
  }
  applyDashboardTableSort();
}

function setDashboardFilter(filter) {
  dashboardFilter = Object.hasOwn(DASHBOARD_FILTER_LABELS, filter) ? filter : 'all';
  renderSummary();
  applyDashboardFilter();
}

function setDashboardGroupFilter(groupId) {
  const requested = String(groupId || '');
  dashboardGroupId = (printerGroupsState.groups || []).some((group) => group.id === requested) ? requested : '';
  if (!window.__PFC_PREACT_DASHBOARD__ && dashboardGroupFilter) dashboardGroupFilter.value = dashboardGroupId;
  renderSummary();
  applyDashboardFilter();
  void loadDashboardHistory();
}

function resetDashboardFilters() {
  dashboardGroupId = '';
  dashboardFilter = 'all';
  if (!window.__PFC_PREACT_DASHBOARD__ && dashboardGroupFilter) dashboardGroupFilter.value = '';
  renderSummary();
  applyDashboardFilter();
  void loadDashboardHistory();
}


function formatQueueTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
}

function queueElapsed(job) {
  const start = new Date(job.startedAt || job.startRequestedAt || 0).getTime();
  const end = new Date(job.finishedAt || 0).getTime();
  if (!start || !end || end < start) return '';
  return formatDuration(Math.max(1, Math.round((end - start) / 1000)));
}

function queueOptionsText(job) {
  const options = job.options || {};
  const parts = [];
  if (options.levelingBeforePrint !== false) parts.push('level');
  if (options.flowCalibrationBeforePrint === true) parts.push('flow calibration');
  if (options.timeLapseBeforePrint === true) parts.push('timelapse');
  if (options.autoReplenishFilament === true) parts.push('auto replenish');
  if (options.filamentEntangleDetect === true) parts.push('entanglement detect');
  if (options.toolMap && Object.keys(options.toolMap).length) parts.push('tool mapping');
  return parts.length ? parts.join(' · ') : 'standard print settings';
}

function queueStatusLabel(status) {
  const labels = {
    queued:'Queued',
    uploading:'Uploading',
    preflight:'Preflight',
    starting:'Starting',
    printing:'Printing',
    needs_review:'Needs review',
    completed:'Completed',
    failed:'Failed',
    cancelled:'Cancelled'
  };
  return labels[status] || status || 'Unknown';
}

function queueCompatibilityMarkup(job) {
  const rows = queueCompatibilityView(job);
  if (!rows.length) return '';
  const summary = rows.map((row) => `${row.label}: ${row.items.length}`).join(' · ');
  return `<details class="queue-compatibility"><summary>${escapeHtml(summary)} <span class="queue-compatibility-hint">— Printer details</span></summary><div class="queue-compatibility-list" tabindex="0" role="region" aria-label="Printer compatibility details">${rows.map((row) =>
    `<div><b>${escapeHtml(row.label)}:</b>${row.items.map((entry) => `<div>${escapeHtml(entry.text)}</div>`).join('')}</div>`
  ).join('')}</div></details>`;
}

function queuePriorityLabel(value) {
  const priority = String(value || 'normal').toLowerCase();
  return priority === 'high' ? 'High' : priority === 'low' ? 'Low' : 'Normal';
}

function queuePriorityOptions(selected) {
  return ['high','normal','low'].map((priority) =>
    `<option value="${priority}"${priority === selected ? ' selected' : ''}>${queuePriorityLabel(priority)}</option>`
  ).join('');
}

function queuePriorityBadge(job) {
  const priority = String(job.priority || 'normal').toLowerCase();
  const effective = String(job.effectivePriority || priority).toLowerCase();
  const aged = job.priorityAged === true && effective !== priority;
  const title = aged ? `Originally ${queuePriorityLabel(priority)}; promoted automatically while waiting` : `${queuePriorityLabel(priority)} queue priority`;
  const text = aged ? `${queuePriorityLabel(effective)} effective` : `${queuePriorityLabel(priority)} priority`;
  return `<span class="queue-priority priority-${escapeHtml(effective)}" title="${escapeHtml(title)}">${escapeHtml(text)}</span>`;
}

function queueJobMarkup(job, { history = false, queuedIndex = -1, queuedCount = 0, canMoveUp = false, canMoveDown = false, readOnly = false } = {}) {
  const terminalTime = history ? (job.finishedAt || job.updatedAt) : job.queuedAt;
  const elapsed = queueElapsed(job);
  const progress = job.status === 'printing' ? `${Math.round(Number(job.maxProgress || 0))}%` : '';
  const error = job.error ? `<div class="queue-job-error">${escapeHtml(job.error)}</div>` : '';
  const meta = history
    ? `${formatQueueTime(terminalTime)}${elapsed ? ` · ${escapeHtml(elapsed)}` : ''}`
    : `${formatQueueTime(job.queuedAt)} · ${escapeHtml(queueOptionsText(job))}`;
  const controls = readOnly ? '' : history
    ? `<button type="button" class="secondary" data-queue-reprint="${escapeHtml(job.id)}">Reprint</button>`
    : `<div class="queue-job-actions">
        ${['queued','needs_review'].includes(job.status) ? `<label class="queue-priority-control">Priority<select data-queue-priority="${escapeHtml(job.id)}">${queuePriorityOptions(String(job.priority || 'normal').toLowerCase())}</select></label>` : ''}
        ${job.status === 'queued' ? `<button type="button" class="queue-order-button" data-queue-up="${escapeHtml(job.id)}" aria-label="Move queued job earlier within its priority" title="Move earlier within ${escapeHtml(queuePriorityLabel(job.effectivePriority))} priority"${!canMoveUp ? ' disabled' : ''}>↑</button><button type="button" class="queue-order-button" data-queue-down="${escapeHtml(job.id)}" aria-label="Move queued job later within its priority" title="Move later within ${escapeHtml(queuePriorityLabel(job.effectivePriority))} priority"${!canMoveDown ? ' disabled' : ''}>↓</button>` : ''}
        ${job.status === 'needs_review' ? `<button type="button" class="secondary" data-queue-recheck="${escapeHtml(job.id)}">${job.restoreRecoveryHold ? 'Review & recheck' : 'Recheck'}</button>` : ''}
        <button type="button" class="danger queue-cancel-button" data-queue-cancel="${escapeHtml(job.id)}">Cancel</button>
      </div>`;
  const printerLabel = job.assignmentMode === 'automatic' && !job.printerId ? 'Next available compatible printer' : (job.printerName || job.printerId || 'Unassigned');
  const printerTarget = job.printerTarget ? `Target printer: ${printerTargetLabel(job.printerTarget)}` : '';
  const groupTarget = job.groupId ? `Printer group: ${job.groupName || job.groupId}` : '';
  const statusText = job.restoreRecoveryHold ? 'Restored — review required' : queueStatusLabel(job.status);
  const statusClass = job.restoreRecoveryHold ? 'restore-hold' : job.status;
  return `<article class="queue-job queue-job-${escapeHtml(job.status)}${job.restoreRecoveryHold ? ' queue-job-restore-hold' : ''}" data-queue-job="${escapeHtml(job.id)}">
    <div class="queue-job-main">
      <div class="queue-job-title"><strong>${escapeHtml(job.fileName)}</strong><span class="queue-job-badges">${queuePriorityBadge(job)}<span class="queue-status ${escapeHtml(statusClass)}">${escapeHtml(statusText)}${progress ? ` · ${progress}` : ''}</span></span></div>
      <div class="queue-job-printer">${escapeHtml(printerLabel)}</div>
      ${printerTarget ? `<div class="queue-job-meta">${escapeHtml(printerTarget)}</div>` : ''}
      ${groupTarget ? `<div class="queue-job-meta">${escapeHtml(groupTarget)}</div>` : ''}
      <div class="queue-job-meta">${escapeHtml(meta)}</div>
      ${job.selectionReason ? `<div class="queue-selection-reason">${escapeHtml(job.selectionReason)}</div>` : ''}
      ${job.status === 'queued' && job.waitingReason ? `<div class="queue-job-meta">${escapeHtml(job.waitingReason)}</div>` : ''}
      ${queueCompatibilityMarkup(job)}
      ${error}
    </div>
    ${controls}
  </article>`;
}

function queueClearanceMarkup(item) {
  const status = queueStatusLabel(item.jobStatus);
  const pending = pendingBedClearanceActions.has(item.printerId);
  return `<article class="queue-job queue-job-clearance" data-bed-clearance-printer="${escapeHtml(item.printerId)}">
    <div class="queue-job-main">
      <div class="queue-job-title"><strong>Clear build plate</strong><span class="queue-status clearance">Waiting</span></div>
      <div class="queue-job-printer">${escapeHtml(item.printerName || item.printerId)}</div>
      <div class="queue-job-meta">${escapeHtml(item.fileName)} · ${escapeHtml(status)} ${escapeHtml(formatQueueTime(item.finishedAt))}</div>
      <div class="queue-job-clearance-note">The next queued print is blocked until the build plate has been cleared.</div>
    </div>
    <div class="queue-job-actions"><button type="button" class="secondary" data-bed-cleared="${escapeHtml(item.printerId)}"${pending ? ' disabled' : ''}>${pending ? 'Continuing…' : 'Bed cleared · continue'}</button></div>
  </article>`;
}

function productionBatchMarkup(batch, { history = false } = {}) {
  const quantity = Math.max(1, Number(batch.quantity || 1));
  const completed = Number(batch.completed || 0);
  const active = Number(batch.active || 0);
  const remaining = Number(batch.remaining || 0);
  const cancelable = Number(batch.cancelable || remaining);
  const failed = Number(batch.failed || 0);
  const cancelled = Number(batch.cancelled || 0);
  const progress = Math.max(0, Math.min(100, Math.round((completed / quantity) * 100)));
  const state = batch.paused ? 'Paused'
    : batch.finished ? (failed ? 'Completed with failures' : cancelled && !completed ? 'Cancelled' : 'Completed')
    : active ? 'Printing'
    : batch.needsReview ? 'Needs review'
    : 'Queued';
  const runs = Array.isArray(batch.runs) ? batch.runs : [];
  const printerTarget = batch.printerTarget ? `Target printer: ${printerTargetLabel(batch.printerTarget)}` : '';
  const groupTarget = batch.groupId ? `Printer group: ${batch.groupName || batch.groupId}` : '';
  const visibleRuns = runs.slice(0, 12);
  const runMarkup = visibleRuns.map((run) => {
    const printer = run.printerName || (run.status === 'queued' ? 'Waiting for compatible printer' : 'Unassigned');
    const pct = run.status === 'printing' ? ` · ${Math.round(Number(run.progress || 0))}%` : '';
    const runStatus = run.restoreRecoveryHold ? 'Restored — review required' : queueStatusLabel(run.status);
    return `<div class="production-run"><span>#${run.sequence} · ${escapeHtml(runStatus)}${pct}</span><span>${escapeHtml(printer)}</span></div>`;
  }).join('');
  const more = runs.length > visibleRuns.length ? `<div class="subtle">+ ${runs.length - visibleRuns.length} more copies</div>` : '';
  const controls = history && batch.finished
    ? `<div class="production-actions"><button type="button" class="secondary" data-production-reprint="${escapeHtml(batch.id)}">Reprint batch</button></div>`
    : !history && !batch.finished ? `<div class="production-actions">
      <button type="button" class="secondary" data-production-action="${batch.paused ? 'resume' : 'pause'}" data-production-batch="${escapeHtml(batch.id)}">${batch.paused ? 'Resume production' : 'Pause production'}</button>
      <label class="queue-priority-control">Priority<select data-production-priority-select="${escapeHtml(batch.id)}">${queuePriorityOptions(String(batch.priority || 'normal').toLowerCase())}</select></label>
      <label class="production-quantity-control">Quantity <input type="number" min="1" max="999" step="1" value="${quantity}" data-production-quantity-input="${escapeHtml(batch.id)}"></label>
      <button type="button" class="secondary" data-production-quantity="${escapeHtml(batch.id)}">Update quantity</button>
      ${cancelable ? `<button type="button" class="danger" data-production-action="cancel" data-production-batch="${escapeHtml(batch.id)}">Cancel remaining</button>` : ''}
    </div>` : '';
  return `<article class="queue-job production-batch${batch.paused ? ' production-paused' : ''}" data-production-card="${escapeHtml(batch.id)}">
    <div class="queue-job-main">
      <div class="queue-job-title"><strong>${escapeHtml(batch.fileName)}</strong><span class="queue-job-badges">${queuePriorityBadge(batch)}<span class="queue-status ${batch.paused ? 'paused' : batch.finished ? 'completed' : active ? 'printing' : 'queued'}">${escapeHtml(state)}</span></span></div>
      <div class="queue-job-printer">Production quantity ${quantity}</div>
      ${printerTarget ? `<div class="queue-job-meta">${escapeHtml(printerTarget)}</div>` : ''}
      ${groupTarget ? `<div class="queue-job-meta">${escapeHtml(groupTarget)}</div>` : ''}
      <div class="production-counts">Completed ${completed} · Printing/preparing ${active} · Remaining ${remaining}${failed ? ` · Failed ${failed}` : ''}${cancelled ? ` · Cancelled ${cancelled}` : ''}</div>
      <div class="production-progress"><span style="width:${progress}%"></span></div>
      <div class="production-runs">${runMarkup}${more}</div>
    </div>
    ${controls}
  </article>`;
}

function queuePriorityView(job) {
  const priority = String(job?.priority || 'normal').toLowerCase();
  const effective = String(job?.effectivePriority || priority).toLowerCase();
  const aged = job?.priorityAged === true && effective !== priority;
  return {
    priority,
    priorityEffective:effective,
    priorityEffectiveLabel:queuePriorityLabel(effective),
    priorityTitle:aged
      ? `Originally ${queuePriorityLabel(priority)}; promoted automatically while waiting`
      : `${queuePriorityLabel(priority)} queue priority`,
    priorityText:aged ? `${queuePriorityLabel(effective)} effective` : `${queuePriorityLabel(priority)} priority`
  };
}

function queueCompatibilityView(job) {
  if (job?.assignmentMode !== 'automatic' || !job?.compatibility || job?.status !== 'queued') return [];
  const groups = [
    ['ready', 'Eligible'],
    ['blocked', 'Waiting'],
    ['needsReview', 'Needs review']
  ];
  return groups.flatMap(([key, label]) => {
    const items = Array.isArray(job.compatibility[key]) ? job.compatibility[key] : [];
    if (!items.length) return [];
    return [{
      key,
      label,
      items:items.map((item, index) => {
        const reasons = Array.isArray(item.reasons) && item.reasons.length
          ? ` — ${item.reasons.map((reason) => reason.text).join(' · ')}`
          : '';
        return {
          key:`${item.printerId || item.printerName || index}`,
          text:`${item.printerName || item.printerId}${reasons}`
        };
      })
    }];
  });
}

function queueJobViewModel(job, { history = false, canMoveUp = false, canMoveDown = false, readOnly = false } = {}) {
  const terminalTime = history ? (job.finishedAt || job.updatedAt) : job.queuedAt;
  const elapsed = queueElapsed(job);
  const progressText = job.status === 'printing' ? `${Math.round(Number(job.maxProgress || 0))}%` : '';
  const meta = history
    ? `${formatQueueTime(terminalTime)}${elapsed ? ` · ${elapsed}` : ''}`
    : `${formatQueueTime(job.queuedAt)} · ${queueOptionsText(job)}`;
  const printerLabel = job.assignmentMode === 'automatic' && !job.printerId
    ? 'Next available compatible printer'
    : (job.printerName || job.printerId || 'Unassigned');
  const priority = queuePriorityView(job);
  return {
    kind:'job',
    id:String(job.id || ''),
    fileName:String(job.fileName || ''),
    status:String(job.status || ''),
    history,
    readOnly,
    restoreRecoveryHold:job.restoreRecoveryHold === true,
    statusText:job.restoreRecoveryHold ? 'Restored — review required' : queueStatusLabel(job.status),
    statusClass:job.restoreRecoveryHold ? 'restore-hold' : String(job.status || ''),
    progressText,
    printerLabel:String(printerLabel),
    printerTarget:job.printerTarget ? `Target printer: ${printerTargetLabel(job.printerTarget)}` : '',
    groupTarget:job.groupId ? `Printer group: ${job.groupName || job.groupId}` : '',
    meta,
    waitingReason:job.status === 'queued' ? job.waitingReason : '',
    selectionReason:String(job.selectionReason || ''),
    error:String(job.error || ''),
    compatibility:queueCompatibilityView(job),
    canMoveUp:Boolean(canMoveUp),
    canMoveDown:Boolean(canMoveDown),
    ...priority
  };
}

function queueClearanceViewModel(item) {
  const status = queueStatusLabel(item.jobStatus);
  return {
    kind:'clearance',
    id:String(item.printerId || ''),
    printerId:String(item.printerId || ''),
    printerName:String(item.printerName || item.printerId || ''),
    meta:`${item.fileName || ''} · ${status} ${formatQueueTime(item.finishedAt)}`,
    pending:pendingBedClearanceActions.has(item.printerId)
  };
}

function productionBatchViewModel(batch, { history = false } = {}) {
  const quantity = Math.max(1, Number(batch.quantity || 1));
  const completed = Number(batch.completed || 0);
  const active = Number(batch.active || 0);
  const remaining = Number(batch.remaining || 0);
  const cancelable = Number(batch.cancelable || remaining);
  const failed = Number(batch.failed || 0);
  const cancelled = Number(batch.cancelled || 0);
  const progress = Math.max(0, Math.min(100, Math.round((completed / quantity) * 100)));
  const statusText = batch.paused ? 'Paused'
    : batch.finished ? (failed ? 'Completed with failures' : cancelled && !completed ? 'Cancelled' : 'Completed')
    : active ? 'Printing'
    : batch.needsReview ? 'Needs review'
    : 'Queued';
  const statusClass = batch.paused ? 'paused'
    : batch.finished ? 'completed'
    : active ? 'printing'
    : batch.needsReview ? 'needs_review'
    : 'queued';
  const runs = Array.isArray(batch.runs) ? batch.runs : [];
  const visibleRuns = runs.slice(0, 12).map((run, index) => {
    const printer = run.printerName || (run.status === 'queued' ? 'Waiting for compatible printer' : 'Unassigned');
    const pct = run.status === 'printing' ? ` · ${Math.round(Number(run.progress || 0))}%` : '';
    const runStatus = run.restoreRecoveryHold ? 'Restored — review required' : queueStatusLabel(run.status);
    return {
      key:String(run.id || run.sequence || index),
      statusText:`#${run.sequence} · ${runStatus}${pct}`,
      printer:String(printer)
    };
  });
  return {
    kind:'production',
    id:String(batch.id || ''),
    fileName:String(batch.fileName || ''),
    history,
    paused:Boolean(batch.paused),
    quantity,
    cancelable,
    progress,
    statusText,
    statusClass,
    printerTarget:batch.printerTarget ? `Target printer: ${printerTargetLabel(batch.printerTarget)}` : '',
    groupTarget:batch.groupId ? `Printer group: ${batch.groupName || batch.groupId}` : '',
    countsText:`Completed ${completed} · Printing/preparing ${active} · Remaining ${remaining}${failed ? ` · Failed ${failed}` : ''}${cancelled ? ` · Cancelled ${cancelled}` : ''}`,
    runs:visibleRuns,
    moreRuns:Math.max(0, runs.length - visibleRuns.length),
    ...queuePriorityView(batch)
  };
}

function publishPrintQueueUiState({ summary, currentJobs, queuedJobs, activeProduction, historyJobs, historyProduction, clearanceItems, readOnly, activeEmptyText }) {
  if (!window.__PFC_PREACT_QUEUE__) return;
  const activeItems = [
    ...clearanceItems.map(queueClearanceViewModel),
    ...activeProduction.map((batch) => productionBatchViewModel(batch)),
    ...currentJobs.map((job) => {
      const queuedIndex = job.status === 'queued' ? queuedJobs.findIndex((queued) => queued.id === job.id) : -1;
      const effectivePriority = String(job.effectivePriority || job.priority || 'normal');
      return queueJobViewModel(job, {
        readOnly,
        canMoveUp:queuedIndex > 0 && String(queuedJobs[queuedIndex - 1]?.effectivePriority || queuedJobs[queuedIndex - 1]?.priority || 'normal') === effectivePriority,
        canMoveDown:queuedIndex >= 0 && queuedIndex < queuedJobs.length - 1 && String(queuedJobs[queuedIndex + 1]?.effectivePriority || queuedJobs[queuedIndex + 1]?.priority || 'normal') === effectivePriority
      });
    })
  ];
  const historyItems = [
    ...historyProduction.map((batch) => productionBatchViewModel(batch, { history:true })),
    ...historyJobs.map((job) => queueJobViewModel(job, { history:true }))
  ];
  const detail = { summary, activeItems, historyItems, activeEmptyText };
  window.__PFC_QUEUE_UI_STATE__ = detail;
  window.dispatchEvent(new CustomEvent('pfc:queue-ui-state', { detail }));
}

function renderPrintQueue() {
  if (!queueDialog) return;
  if (activeRoute === '/') renderDashboardProductionQueue();
  const jobs = Array.isArray(queueState?.jobs) ? queueState.jobs : [];
  const productionBatches = Array.isArray(queueState?.productionBatches) ? queueState.productionBatches : [];
  const standaloneJobs = jobs.filter((job) => !job.productionBatchId);
  const queuedJobs = jobs.filter((job) => job.status === 'queued');
  const activeJobs = jobs.filter((job) => ['uploading','preflight','starting','printing'].includes(job.status));
  const reviewJobs = jobs.filter((job) => job.status === 'needs_review');
  const currentJobs = standaloneJobs.filter((job) => ['uploading','preflight','starting','printing','needs_review','queued'].includes(job.status));
  const activeProduction = productionBatches.filter((batch) => !batch.finished);
  const historyProduction = productionBatches.filter((batch) => batch.finished).reverse().slice(0, 100);
  const clearanceItems = Array.isArray(queueState?.bedClearance) ? queueState.bedClearance : [];
  const allHistoryJobs = jobs.filter((job) => ['completed', 'failed', 'cancelled'].includes(job.status));
  const historyJobs = standaloneJobs.filter((job) => ['completed', 'failed', 'cancelled'].includes(job.status)).reverse().slice(0, 100);
  const clearableHistoryJobs = allHistoryJobs.filter((job) => !(job.bedClearanceRequired === true && !job.bedClearedAt));
  const outstanding = currentJobs.length + activeProduction.length + clearanceItems.length;
  const historyCount = historyJobs.length + historyProduction.length;
  const productionText = activeProduction.length ? ` · ${activeProduction.length} production batch${activeProduction.length === 1 ? '' : 'es'}` : '';
  let summary = outstanding
    ? `${activeJobs.length} active · ${queuedJobs.length} queued copies · ${reviewJobs.length} needs review${productionText} · ${clearanceItems.length} awaiting bed clearance · ${historyCount} recent history`
    : `${historyCount ? `${historyCount} history item${historyCount === 1 ? '' : 's'}` : 'No queued prints'}`;

  updateSidebarCountBadge(queueButtonCount, outstanding, 'outstanding queue items');

  if (clearQueueHistoryBtn) {
    clearQueueHistoryBtn.hidden = !canPurgeFarmRecords();
    clearQueueHistoryBtn.disabled = !canPurgeFarmRecords() || clearableHistoryJobs.length === 0;
    clearQueueHistoryBtn.title = clearanceItems.length ? 'History items holding an uncleared-bed interlock are retained until the bed is confirmed clear.' : '';
  }

  const params = new URLSearchParams(activeRoute === '/queue' ? location.search : '');
  const printerId = params.get('printer');
  const queueView = params.get('view');
  const productionScoped = Boolean(queueView && !printerId && Object.hasOwn(productionQueueViews, queueView));
  const printerScope = document.querySelector('#queuePrinterScope');
  const scoped = Boolean(printerId || productionScoped);
  printerScope.hidden = !scoped;
  queueDialog.querySelector('.queue-history-section').hidden = scoped;
  let visibleJobs = printerId ? jobs.filter(job => job.printerId === printerId
    && ['uploading','preflight','starting','printing','needs_review','queued'].includes(job.status)) : currentJobs;
  let visibleClearance = scoped ? [] : clearanceItems;
  let activeEmptyText = printerId ? 'No active or queued jobs for this printer.' : 'No active, queued or review-blocked jobs.';
  if (printerId) {
    printerScope.querySelector('strong').textContent = fleet.find(printer => printer.id === printerId)?.name
      || visibleJobs[0]?.printerName || printerId;
    summary = `${visibleJobs.length} active or queued ${visibleJobs.length === 1 ? 'job' : 'jobs'} for this printer`;
  } else if (productionScoped) {
    const groupId = params.get('group');
    const group = groupId ? printerGroupsState.groups?.find(item => item.id === groupId) || { id:groupId } : null;
    const { pending, oldest, blocked, beds } = productionQueueSnapshot(queueState, group, fleet.map(printer => printer.id));
    visibleJobs = { queued:pending, oldest:oldest ? [oldest] : [], blocked, clearance:[] }[queueView];
    if (queueView === 'clearance') visibleClearance = beds;
    printerScope.querySelector('strong').textContent = group ? group.name || 'Selected printer group' : 'All printers';
    summary = productionQueueViews[queueView];
    activeEmptyText = queueView === 'clearance' ? 'No beds waiting to be cleared.' : 'No queued jobs match this view.';
  }

  if (window.__PFC_PREACT_QUEUE__) {
    if (queuePointerInteractionActive) {
      queueRenderPending = true;
      return;
    }
    publishPrintQueueUiState({
      summary,
      currentJobs:visibleJobs,
      queuedJobs,
      activeProduction:scoped ? [] : activeProduction,
      historyJobs:scoped ? [] : historyJobs,
      historyProduction:scoped ? [] : historyProduction,
      clearanceItems:visibleClearance,
      readOnly:scoped,
      activeEmptyText
    });
    queueRenderPending = false;
    return;
  }

  if (queueSummary) queueSummary.textContent = summary;
  if (queueActiveList) {
    const clearanceMarkup = visibleClearance.map(queueClearanceMarkup).join('');
    const productionMarkup = scoped ? '' : activeProduction.map((batch) => productionBatchMarkup(batch)).join('');
    const jobsMarkup = visibleJobs.map((job) => {
      const queuedIndex = job.status === 'queued' ? queuedJobs.findIndex((queued) => queued.id === job.id) : -1;
      const effectivePriority = String(job.effectivePriority || job.priority || 'normal');
      return queueJobMarkup(job, {
        readOnly:scoped,
        queuedIndex,
        queuedCount: queuedJobs.length,
        canMoveUp:queuedIndex > 0 && String(queuedJobs[queuedIndex - 1]?.effectivePriority || queuedJobs[queuedIndex - 1]?.priority || 'normal') === effectivePriority,
        canMoveDown:queuedIndex >= 0 && queuedIndex < queuedJobs.length - 1 && String(queuedJobs[queuedIndex + 1]?.effectivePriority || queuedJobs[queuedIndex + 1]?.priority || 'normal') === effectivePriority
      });
    }).join('');
    const nextActiveMarkup = clearanceMarkup || productionMarkup || jobsMarkup
      ? `${clearanceMarkup}${productionMarkup}${jobsMarkup}`
      : `<div class="queue-empty">${activeEmptyText}</div>`;
    if (queuePointerInteractionActive) {
      queueRenderPending = true;
    } else {
      const compatibilityState = new Map([...queueActiveList.querySelectorAll('[data-queue-job]')].map((job) => {
        const details = job.querySelector('.queue-compatibility');
        return [job.dataset.queueJob, {
          open:details?.open,
          scrollTop:details?.querySelector('.queue-compatibility-list')?.scrollTop || 0,
          focus:details?.contains(document.activeElement)
            ? (document.activeElement.tagName === 'SUMMARY' ? 'summary' : '.queue-compatibility-list') : null
        }];
      }));
      queueActiveList.innerHTML = nextActiveMarkup;
      for (const job of queueActiveList.querySelectorAll('[data-queue-job]')) {
        const saved = compatibilityState.get(job.dataset.queueJob);
        const details = job.querySelector('.queue-compatibility');
        if (!saved || !details) continue;
        details.open = Boolean(saved.open);
        details.querySelector('.queue-compatibility-list').scrollTop = saved.scrollTop;
        if (saved.focus) details.querySelector(saved.focus)?.focus({ preventScroll:true });
      }
      queueRenderPending = false;
    }
  }
  if (queueHistoryList) {
    const productionHistoryMarkup = historyProduction.map((batch) => productionBatchMarkup(batch, { history:true })).join('');
    const jobHistoryMarkup = historyJobs.map((job) => queueJobMarkup(job, { history:true })).join('');
    queueHistoryList.innerHTML = productionHistoryMarkup || jobHistoryMarkup
      ? `${productionHistoryMarkup}${jobHistoryMarkup}`
      : '<div class="queue-empty">Completed, failed and cancelled queued prints will appear here.</div>';
  }
}

function openQueueAfterPrinterDetails() {
  if (document.querySelector('#printerMapFullscreen').open) {
    navigateController('/queue');
  } else {
    renderPrintQueue();
    queueDialog.showModal();
  }
}

async function refreshPrintQueue() {
  queueState = await api('/api/queue');
  renderPrintQueue();
}

function formatBytes(bytes) {
  const value = Number(bytes || 0);
  if (!Number.isFinite(value) || value <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const power = Math.min(units.length - 1, Math.floor(Math.log(value) / Math.log(1024)));
  const amount = value / (1024 ** power);
  return `${amount >= 10 || power === 0 ? amount.toFixed(0) : amount.toFixed(1)} ${units[power]}`;
}

function libraryRequirementSummary(file) {
  const requirements = file?.requirements || {};
  const logicalTools = Array.isArray(requirements.logicalTools) ? requirements.logicalTools : [];
  const materials = [...new Set(logicalTools.map((tool) => String(tool.material || '').trim()).filter(Boolean))];
  const nozzles = [...new Set(logicalTools.map((tool) => Number(tool.nozzleDiameter)).filter((value) => Number.isFinite(value) && value > 0).map((value) => value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')))];
  const colors = [...new Set(logicalTools.map((tool) => normalizeColor(tool.color)).filter(Boolean))];
  const parts = [];
  if (materials.length) parts.push(materials.join(' / '));
  if (nozzles.length) parts.push(`${nozzles.join(' / ')} mm nozzle`);
  if (Number(requirements.toolCount || 0) > 0) parts.push(`${requirements.toolCount} tool${Number(requirements.toolCount) === 1 ? '' : 's'}`);
  if (colors.length) parts.push(`${colors.length} colour${colors.length === 1 ? '' : 's'}`);
  return parts.join(' · ') || 'Requirements not detected';
}

function libraryFileColors(file) {
  const logicalTools = Array.isArray(file?.requirements?.logicalTools) ? file.requirements.logicalTools : [];
  return [...new Set(logicalTools.map((tool) => normalizeColor(tool.color)).filter(Boolean))];
}

function libraryColorsMarkup(file) {
  const colors = libraryFileColors(file);
  if (!colors.length) return '';
  return `<div class="library-file-colors">
    <span class="library-file-colors-label">Colours</span>
    <div class="library-color-list">
      ${colors.map((color) => `<span class="library-color-item">
        <i class="material-swatch" style="background:${escapeHtml(color)}" aria-hidden="true"></i>
        <span><b>${escapeHtml(color)}</b><small>${escapeHtml(filamentRgbText(color) || '')}</small></span>
      </span>`).join('')}
    </div>
  </div>`;
}

function librarySearchText(file) {
  const requirements = file?.requirements || {};
  const logicalTools = Array.isArray(requirements.logicalTools) ? requirements.logicalTools : [];
  return [
    file?.fileName,
    file?.description,
    ...(file?.tags || []),
    file?.printerTarget?.adapterType,
    file?.printerTarget?.model,
    printerTargetLabel(file?.printerTarget),
    file?.sha256,
    ...logicalTools.flatMap((tool) => [tool.material, tool.color, tool.nozzleDiameter])
  ].filter(Boolean).join(' ').toLowerCase();
}

function libraryPreviewMarkup(file) {
  if (file?.previewUrl) {
    const alt = `Preview of ${file.fileName || 'print file'}`;
    return `<button type="button" class="library-file-preview" data-library-preview="${escapeHtml(file.id)}" title="Open larger preview">
      <img src="${escapeHtml(file.previewUrl)}" alt="${escapeHtml(alt)}" loading="lazy" />
    </button>`;
  }
  return `<div class="library-file-preview library-file-preview-empty" aria-label="No preview available">
    <span aria-hidden="true">◇</span>
    <small>No preview</small>
  </div>`;
}

// A current raw-material estimate: no printer electricity, labour or historical
// queue price is implied. Never format unknown/partial totals as zero.
function libraryCostView(file) {
  const estimate = file?.costEstimate;
  const amount = estimate?.totalCost;
  const currency = String(estimate?.currency || '').trim().toUpperCase();
  const complete = estimate?.complete === true
    && typeof amount === 'number' && Number.isFinite(amount) && amount >= 0
    && /^[A-Z]{3}$/.test(currency);
  if (!complete) {
    return {
      available:false,
      value:'Unavailable',
      detail:String(estimate?.issue || 'No reliable sliced filament usage and catalogue prices are available')
        + ' · Check Edit details or the Reports filament cost catalogue.'
    };
  }
  const precision = amount > 0 && amount < 0.01 ? 4 : 2;
  let value;
  try {
    value = new Intl.NumberFormat('en-GB', {
      style:'currency', currency,
      minimumFractionDigits:precision === 4 ? 2 : 2,
      maximumFractionDigits:precision
    }).format(amount);
  } catch {
    value = currency + ' ' + amount.toFixed(precision);
  }
  const weight = estimate.grams;
  const weightText = typeof weight === 'number' && Number.isFinite(weight) && weight >= 0
    ? ' · ' + weight.toLocaleString('en-GB', { maximumFractionDigits:3 }) + ' g sliced'
    : '';
  return {
    available:true,
    value,
    detail:'Current filament catalogue prices' + weightText + ' · Estimate only, excludes overheads.'
  };
}

function librarySaleView(file) {
  const sale=file?.saleEstimate || {};
  const lots=Number(sale.lotsPerPrint || file?.lotsPerPrint || 1);
  const sundries=Number(sale.sundriesCost || 0);
  const money=(amount)=>{
    if (!Number.isFinite(amount) || !sale.currency) return 'Unavailable';
    try {
      return new Intl.NumberFormat('en-GB',{style:'currency',currency:sale.currency}).format(amount);
    } catch {return sale.currency+' '+amount.toFixed(2);}
  };
  const available=sale.complete===true && Number.isFinite(sale.sellingPrice);
  const includeTime=available && Number(sale.hourlyCostRate)>0;
  const includeLabour=available && Number(sale.labourCost)>0;
  const timeDetail=includeTime
    ? ` + print time ${money(sale.printTimeCost)} (${money(sale.hourlyCostRate)}/h)` : '';
  const labourDetail=includeLabour
    ? ` (including ${money(sale.labourCost)} labour at ${money(sale.labourHourlyRate)}/h)` : '';
  return {
    available,
    price:available ? money(sale.sellingPrice) : 'Unavailable',
    perLot:available && lots>1 ? money(sale.sellingPricePerLot) : '',
    timeCost:includeTime ? `Print time: ${money(sale.printTimeCost)}` : '',
    detail:available
      ? `Filament ${money(sale.filamentCost)}${timeDetail} + sundries ${money(sundries)}${labourDetail} · ${sale.profitPercent}% ${sale.profitMethod==='margin'?'gross margin':'markup'} · ${sale.taxRate ?? 0}% tax included (${money(sale.taxAmount ?? 0)})`
      : (sale.issue || 'Sell price estimate is not configured'),
    lots
  };
}

// A controlled choice for new costs. Keep an older custom label as a
// selectable, read-only legacy option when editing existing saved library data.
const LIBRARY_SUNDRY_ITEMS=Object.freeze([
  'Packaging','Postage','Hardware','Labour','Miscellaneous'
]);
function addLibrarySundryRow(root, entry = {}) {
  if (!root || root.children.length >= 30) return;
  const existing=String(entry?.label || '').trim();
  const matched=LIBRARY_SUNDRY_ITEMS.find(item=>item.toLowerCase()===existing.toLowerCase()) || '';
  const legacy=existing && !matched
    ? `<option value="${escapeHtml(existing)}" selected>${escapeHtml(existing)} (previously saved)</option>`
    : '';
  const options=LIBRARY_SUNDRY_ITEMS.map(item=>
    `<option value="${escapeHtml(item)}"${item===matched?' selected':''}>${escapeHtml(item)}</option>`).join('');
  const isLegacyLabour=existing.toLowerCase()==='labour' && entry.minutes===undefined
    && entry.quantity!==undefined && entry.unitCost!==undefined;
  const row=document.createElement('div');
  row.className='library-sundry-row';
  if(isLegacyLabour){
    row.dataset.legacyLabour='true';
    row.dataset.legacyQuantity=String(entry.quantity);
    row.dataset.legacyUnitCost=String(entry.unitCost);
  }
  row.innerHTML=`<label>Sundry item
      <select data-sundry-label required aria-label="Sundry item">
        <option value=""${existing?'':' selected'} disabled>Select sundry item</option>
        ${options}${legacy}
      </select>
    </label>
    <label data-sundry-standard>Qty<input data-sundry-qty type="number" min="1" max="10000" step="1" value="${escapeHtml(String(entry.quantity ?? 1))}" /></label>
    <label data-sundry-standard>Unit cost<input data-sundry-cost type="number" min="0" max="1000000" step="0.01" inputmode="decimal" value="${escapeHtml(Number(entry.unitCost ?? 0).toFixed(2))}" /></label>
    <label data-sundry-labour hidden>Labour minutes<input data-sundry-minutes type="number" min="1" max="10000" step="1" inputmode="numeric" value="${escapeHtml(String(entry.minutes ?? ''))}" aria-label="Labour minutes" /></label>
    <button type="button" class="danger library-remove-sundry" data-remove-sundry aria-label="Remove sundry item">Remove</button>
    <small data-sundry-legacy-note hidden>Previously saved fixed labour cost is retained until you enter minutes. A global labour hourly rate is configured in Reports &amp; finance → Price settings.</small>`;
  const labelInput=row.querySelector('[data-sundry-label]');
  const minuteInput=row.querySelector('[data-sundry-minutes]');
  const refreshFields=()=>{
    const labour=labelInput?.value.toLowerCase()==='labour';
    row.classList.toggle('is-labour',labour);
    for(const field of row.querySelectorAll('[data-sundry-standard]')){
      field.hidden=labour;
      const input=field.querySelector('input');
      if(input)input.required=!labour;
    }
    const minutesField=row.querySelector('[data-sundry-labour]');
    if(minutesField)minutesField.hidden=!labour;
    if(minuteInput)minuteInput.required=labour && row.dataset.legacyLabour!=='true';
    const note=row.querySelector('[data-sundry-legacy-note]');
    if(note)note.hidden=!(labour && row.dataset.legacyLabour==='true' && !minuteInput?.value.trim());
  };
  labelInput?.addEventListener('change',refreshFields);
  minuteInput?.addEventListener('input',refreshFields);
  // Unit costs are currency; show two decimal places when editing saved rows.
  const costInput=row.querySelector('[data-sundry-cost]');
  costInput?.addEventListener('blur',()=>{
    const raw=costInput.value.trim();
    const value=Number(raw);
    if(raw!=='' && Number.isFinite(value) && value>=0 && value<=1000000) {
      costInput.value=(Math.round((value+Number.EPSILON)*100)/100).toFixed(2);
    }
  });
  refreshFields();
  root.append(row);
}
function renderLibrarySundries(root, entries = []) {
  if (!root) return;
  root.replaceChildren();
  for (const entry of entries) addLibrarySundryRow(root,entry);
}
function collectLibrarySundries(root) {
  return [...(root?.querySelectorAll('.library-sundry-row') || [])].map(row=>{
    const label=row.querySelector('[data-sundry-label]')?.value.trim() || '';
    if (!label || label.length>100) throw new Error('Select a sundry item');
    if(label.toLowerCase()==='labour') {
      const raw=row.querySelector('[data-sundry-minutes]')?.value.trim() || '';
      if(raw==='' && row.dataset.legacyLabour==='true'){
        return {label:'Labour',quantity:Number(row.dataset.legacyQuantity),
          unitCost:Number(row.dataset.legacyUnitCost)};
      }
      const minutes=Number(raw);
      if(raw==='' || !Number.isInteger(minutes) || minutes<1 || minutes>10000) {
        throw new Error('Labour minutes must be an integer between 1 and 10000');
      }
      return {label:'Labour',minutes};
    }
    const quantityValue=row.querySelector('[data-sundry-qty]')?.value;
    const quantity=Number(quantityValue);
    const unitCostValue=row.querySelector('[data-sundry-cost]')?.value;
    const unitCost=Number(unitCostValue);
    if (quantityValue==='' || !Number.isInteger(quantity) || quantity<1 || quantity>10000)
      throw new Error('Sundry quantity must be 1–10000');
    if (unitCostValue==='' || !Number.isFinite(unitCost) || unitCost<0 || unitCost>1000000) {
      throw new Error('Sundry unit cost must be between zero and 1000000');
    }
    return {label,quantity,unitCost};
  });
}
for (const container of [libraryAddSundries,libraryMetadataSundries]) {
  container?.addEventListener('click',event=>{
    const remove=event.target.closest('[data-remove-sundry]');
    if (remove) remove.closest('.library-sundry-row')?.remove();
  });
}
document.querySelectorAll('[data-library-add-sundry]').forEach(button=>button.addEventListener('click',()=>{
  const container=button.dataset.libraryAddSundry==='add' ? libraryAddSundries : libraryMetadataSundries;
  addLibrarySundryRow(container);
  container?.lastElementChild?.querySelector('[data-sundry-label]')?.focus();
}));

function libraryBatchQuantity() {
  return Math.max(1,Math.min(999,Math.trunc(Number(libraryEstimateQuantity?.value)||1)));
}
function libraryBatchCostView(file) {
  const estimate=file?.costEstimate || {};
  const quantity=libraryBatchQuantity();
  if(quantity===1 || !estimate.complete || !Number.isFinite(estimate.totalCost)) return '';
  const currency=String(estimate.currency || '');
  const total=estimate.totalCost*quantity;
  try {
    return new Intl.NumberFormat('en-GB',{style:'currency',currency,
      minimumFractionDigits:2,maximumFractionDigits:total>0&&total<.01?4:2}).format(total);
  } catch {return currency+' '+total.toFixed(2);}
}
function libraryProductionInfo(file) {
  const weight=libraryWeightGrams(file);
  const duration=libraryPrintSeconds(file);
  return {
    weight:libraryWeightLabel(weight),
    duration:libraryTimeLabel(duration),
    detail:'Slicer estimate; actual production times may vary.'
  };
}
function libraryReadinessView(file) {
  const readiness=file?.readiness || {};
  const level=['ready','busy','offline','attention','incompatible'].includes(readiness.level)
    ? readiness.level : 'attention';
  const labels={ready:'Ready now',busy:'Printer busy',offline:'Printer offline',
    attention:'Needs attention',incompatible:'Incompatible'};
  return {
    level,
    label:labels[level],
    detail:String(readiness.message || 'Compatibility is checked when queued')
  };
}
function libraryFileMarkup(file) {
  const cost = libraryCostView(file);
  const production = libraryProductionInfo(file);
  const batchCost = libraryBatchCostView(file);
  const readiness = libraryReadinessView(file);
  const sale = librarySaleView(file);
  const usage = file.usage || {};
  const lastPrinted = usage.lastPrintedAt ? `Last printed ${formatLastSeen(usage.lastPrintedAt)}` : 'Not printed yet';
  const count = Number(usage.completedPrints || 0);
  const historyCount = `${count} completed print${count === 1 ? '' : 's'}`;
  const warning = file.requirements?.warning ? `<div class="library-warning">${escapeHtml(file.requirements.warning)}</div>` : '';
  const description = String(file.description || '').trim();
  const printer = file.printerTarget ? printerTargetLabel(file.printerTarget) : 'Any supported printer';
  const selected = file.id === librarySelectedFileId;
  return `<article class="library-file library-file-row${selected ? ' is-selected' : ''}" data-library-file="${escapeHtml(file.id)}" role="listitem" data-library-selected="${selected}">
    <div class="library-cell library-selection-cell">
      <button type="button" class="library-select-button" data-library-select="${escapeHtml(file.id)}"
        aria-pressed="${selected}" aria-label="${escapeHtml(selected ? 'Deselect ' : 'Select ')}${escapeHtml(file.fileName)}"
        title="${selected ? 'Deselect file' : 'Select file'}"><span class="library-selection-indicator" aria-hidden="true"></span></button>
    </div>
    <div class="library-cell library-preview-cell">${libraryPreviewMarkup(file)}</div>
    <div class="library-cell library-file-cell library-file-main">
      <div class="library-file-title"><strong title="${escapeHtml(file.fileName)}">${escapeHtml(file.fileName)}</strong>${file.favourite ? '<span class="library-fav-mark" title="Favourite">★</span>' : ''}</div>
      ${file.category ? `<button type="button" class="library-category" data-library-filter-category="${escapeHtml(file.category)}" aria-label="Filter library by category: ${escapeHtml(file.category)}" title="Show files in category: ${escapeHtml(file.category)}">${escapeHtml(file.category)}</button>` : ''}
      <button type="button" class="library-readiness library-readiness-${readiness.level}" data-library-filter-readiness="${escapeHtml(readiness.level)}" aria-label="Filter library by status: ${escapeHtml(readiness.label)}" title="${escapeHtml(readiness.detail)}">${escapeHtml(readiness.label)}</button>
      ${Array.isArray(file.tags)&&file.tags.length ? `<div class="library-tags">${file.tags.map((tag)=>`<button type="button" class="library-tag" data-library-filter-tag="${escapeHtml(tag)}" aria-label="Filter library by tag: ${escapeHtml(tag)}" title="Show files tagged: ${escapeHtml(tag)}">${escapeHtml(tag)}</button>`).join('')}</div>` : ''}
      <small class="library-file-size">${escapeHtml(formatBytes(file.size))}</small>
      ${description ? `<div class="library-file-description">${escapeHtml(description)}</div>` : ''}
      ${warning}
    </div>
    <div class="library-cell library-uploader-cell"><span class="library-cell-label">Uploaded by</span><span>${escapeHtml(file.uploader?.label || 'Unknown / legacy')}</span></div>
    <div class="library-cell library-target-cell">
      <span class="library-cell-label">Printer</span>
      <span class="library-target-value">${escapeHtml(printer)}</span>
    </div>
    <div class="library-cell library-requirements-cell">
      <span class="library-cell-label">Filament &amp; requirements</span>
      <div class="library-file-requirements">${escapeHtml(libraryRequirementSummary(file))}</div>
      <div class="library-production-meta"><span title="Estimated print duration">⏱ ${escapeHtml(production.duration)}</span><span title="Sliced filament usage">◉ ${escapeHtml(production.weight)}</span></div>
      ${libraryColorsMarkup(file)}
    </div>
    <div class="library-cell library-cost-cell">
      <div class="library-print-cost${cost.available ? '' : ' unavailable'}" data-library-cost>
        <span class="library-print-cost-icon" aria-hidden="true"></span>
        <div class="library-print-cost-copy">
          <span class="library-print-cost-label">Estimated material cost / print</span>
          <strong class="library-print-cost-value">${escapeHtml(cost.value)}</strong>
          ${batchCost ? `<small class="library-batch-estimate">Batch ×${libraryBatchQuantity()}: ${escapeHtml(batchCost)} material</small>` : ''}
          <small class="library-print-cost-detail">${escapeHtml(cost.detail)}</small>
        </div>
      </div>
    </div>
    <div class="library-cell library-lots-cell">
      <span class="library-cell-label">Sale lots</span>
      <strong class="library-lots-value">${sale.lots}</strong>
      <small>per print</small>
    </div>
    <div class="library-cell library-sale-cell">
      <div class="library-sale-price${sale.available?'':' unavailable'}" title="${escapeHtml(sale.detail)}">
        <span class="library-cell-label">Min. sell price</span>
        <strong class="library-sale-value">${escapeHtml(sale.available ? (sale.lots>1 ? sale.perLot : sale.price) : 'Unavailable')}</strong>
        <small>${sale.available ? (sale.lots>1 ? 'per sale lot · incl. tax' : 'per print · incl. tax') : 'No complete price estimate'}</small>
        ${sale.available&&sale.lots>1 ? `<small>Print total: ${escapeHtml(sale.price)}</small>` : ''}
        ${sale.timeCost ? `<small>${escapeHtml(sale.timeCost)}</small>` : ''}
      </div>
    </div>
    <div class="library-cell library-history-cell">
      <span class="library-cell-label">History</span>
      <strong>${escapeHtml(historyCount)}</strong>
      <span>${escapeHtml(lastPrinted)}</span>
      <small>Added ${escapeHtml(formatLastSeen(file.addedAt || file.stagedAt))}</small>
    </div>
  </article>`;
}

function libraryFileViewModel(file) {
  const cost = libraryCostView(file);
  const production = libraryProductionInfo(file);
  const batchCost = libraryBatchCostView(file);
  const readiness = libraryReadinessView(file);
  const sale = librarySaleView(file);
  const usage = file?.usage || {};
  const completedPrints = Number(usage.completedPrints || 0);
  const lastPrinted = usage.lastPrintedAt ? `Last printed ${formatLastSeen(usage.lastPrintedAt)}` : 'Not printed from queue yet';
  const colours = libraryFileColors(file).map((hex) => ({
    hex,
    rgb:filamentRgbText(hex) || ''
  }));
  return {
    id:String(file?.id || ''),
    fileName:String(file?.fileName || ''),
    sizeText:formatBytes(file?.size),
    description:String(file?.description || '').trim(),
    printerTarget:file?.printerTarget ? printerTargetLabel(file.printerTarget) : '',
    requirements:libraryRequirementSummary(file),
    colours,
    cost,
    batchCost,
    batchQuantity:libraryBatchQuantity(),
    category:String(file?.category || ''),
    production,
    readiness,
    sale,
    tags:Array.isArray(file?.tags) ? file.tags : [],
    favourite:file?.favourite===true,
    selected:file?.id === librarySelectedFileId,
    historyCount:`${completedPrints} completed print${completedPrints === 1 ? '' : 's'}`,
    historyLast:usage.lastPrintedAt ? `Last printed ${formatLastSeen(usage.lastPrintedAt)}` : 'Not printed yet',
    uploaderLabel:file?.uploader?.label || 'Unknown / legacy',
    historyAdded:`Added ${formatLastSeen(file?.addedAt || file?.stagedAt)}`,
    meta:`Added ${formatLastSeen(file?.addedAt || file?.stagedAt)} · ${completedPrints} completed print${completedPrints === 1 ? '' : 's'} · ${lastPrinted}`,
    warning:String(file?.requirements?.warning || ''),
    previewUrl:String(file?.previewUrl || ''),
    deleteDisabled:libraryDeletionBlocked(file),
    deleteTitle:libraryDeletionBlocked(file) ? (usage.deletionReason||'Finish or cancel linked work and confirm bed clearance before deleting this file') : ''
  };
}

function publishPrintLibraryUiState({ files, visible, summary, query, pagination }) {
  if (!window.__PFC_PREACT_LIBRARY__) return;
  const detail = {
    summary,
    files:visible.map(libraryFileViewModel),
    pagination,
    emptyText:files.length
      ? 'No library files match this search.'
      : 'No files in the Print Library yet. Add a G-code, GX or 3MF file to get started.'
  };
  window.__PFC_LIBRARY_UI_STATE__ = detail;
  window.dispatchEvent(new CustomEvent('pfc:library-ui-state', { detail }));
}

// This affects presentation only; the HTTP authorization policy is authoritative.
function canPurgeFarmRecords(){const role=document.body.dataset.authRole;return !role||role==='administrator';}

function selectedLibraryFile() {
  return (libraryState.files || []).find((file) => file.id === librarySelectedFileId) || null;
}

function libraryDeletionBlocked(file){
  const usage=file?.usage||{};
  return usage.deletionBlocked===true||Number(usage.activeReferences||0)>0||Number(usage.bedClearanceReferences||0)>0;
}

function updateLibrarySelectionToolbar() {
  const file = selectedLibraryFile();
  const ready = Boolean(file) && !libraryActionBusy;
  if (librarySelectionStatus) librarySelectionStatus.textContent = file
    ? `Selected: ${file.fileName}`
    : 'Select a file to enable actions';
  if (libraryQueueSelectedBtn) libraryQueueSelectedBtn.disabled = !ready;
  if (libraryEditSelectedBtn) libraryEditSelectedBtn.disabled = !ready;
  if (libraryFavouriteSelectedBtn) {
    libraryFavouriteSelectedBtn.disabled = !ready;
    libraryFavouriteSelectedBtn.textContent = file?.favourite ? '★ Remove favourite' : '☆ Favourite';
  }
  const ownerButton=document.querySelector('#libraryOwnerSelectedBtn');
  if(ownerButton){ownerButton.hidden=document.body.dataset.authRole!=='administrator';ownerButton.disabled=!ready;}
  const referenced = libraryDeletionBlocked(file);
  if (libraryDeleteSelectedBtn) {
    libraryDeleteSelectedBtn.hidden = !canPurgeFarmRecords();
    libraryDeleteSelectedBtn.disabled = !canPurgeFarmRecords() || !ready || referenced;
    libraryDeleteSelectedBtn.title = referenced
      ? (file?.usage?.deletionReason||'Finish or cancel linked work and confirm bed clearance before deleting this file')
      : (file ? 'Delete the selected library file and its linked print history' : 'Select a file to delete');
  }
}

function selectLibraryFile(id, { focus = false } = {}) {
  if (!(libraryState.files || []).some((file) => file.id === id)) return;
  librarySelectedFileId = librarySelectedFileId === id ? null : id;
  // Selection changes must not reset the row-only scroll position. Sorting,
  // paging and filtering still scroll to the first result intentionally.
  renderPrintLibrary({ preserveScroll:true });
  if (focus) libraryList?.querySelector(`[data-library-select="${CSS.escape(id)}"]`)?.focus({ preventScroll:true });
}

function renderLibraryStorage(){
  const storage=libraryState.storage,mine=document.querySelector('#libraryMyStorage');
  mine.hidden=!storage?.mine;
  if(storage?.mine)mine.textContent=`Storage charged to your account: ${formatBytes(storage.mine.bytes)} / ${formatBytes(storage.mine.limit)} · ${storage.mine.files} file${storage.mine.files===1?'':'s'}`;
}

function libraryFilters() {
  return {
    uploader:libraryUploaderFilter?.value || '',currentUserId:libraryState.storage?.mine?.id,
    query:String(librarySearchInput?.value || ''),
    printer:libraryPrinterFilter?.value || '',
    material:libraryMaterialFilter?.value || '',
    tag:libraryTagFilter?.value || '',
    category:libraryCategoryFilter?.value || '',
    cost:libraryCostFilter?.value || '',
    readiness:libraryReadinessFilter?.value || '',
    favourites:libraryFavouritesFilter?.checked === true,
    sort:librarySortKey,direction:librarySortDirection
  };
}
function libraryFacetOptions() {
  const files=Array.isArray(libraryState?.files) ? libraryState.files : [];
  if(libraryUploaderFilter){
    const selected=libraryUploaderFilter.value;
    const uploaders=new Map(files.filter(file=>file.uploader?.status==='account').map(file=>[file.uploader.id,file.uploader.label]));
    libraryUploaderFilter.innerHTML='<option value="">All accounts</option>'+ (libraryState.storage?.mine?'<option value="mine">My uploads</option>':'')
      +[...uploaders].sort((a,b)=>a[1].localeCompare(b[1])).map(([id,label])=>'<option value="'+escapeHtml(id)+'">'+escapeHtml(label)+'</option>').join('')
      +'<option value="legacy">Unknown / legacy</option><option value="deleted">Deleted accounts</option>';
    if([...libraryUploaderFilter.options].some(option=>option.value===selected))libraryUploaderFilter.value=selected;
  }
  const printers=libraryPrinterFilterOptions(files, printerTargetLabel);
  const materials=[...new Set(files.flatMap(libraryMaterials))].sort((a,b)=>a.localeCompare(b));
  const tags=[...new Set(files.flatMap(x=>x.tags || []))].sort((a,b)=>a.localeCompare(b));
  const categories=[...new Set(files.map(x=>x.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  if (libraryPrinterFilter) {
    const previous=libraryPrinterFilter.value;
    libraryPrinterFilter.innerHTML='<option value="">All printer types</option>'
      +printers.map(({value,label})=>`<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`).join('');
    if (printers.some((option)=>option.value===previous)) libraryPrinterFilter.value=previous;
  }
  for(const [el,items,label] of [
    [libraryMaterialFilter,materials,'All materials'],
    [libraryTagFilter,tags,'All tags'],
    [libraryCategoryFilter,categories,'All categories']
  ]) {
    if (!el) continue;
    const previous=el.value;
    el.innerHTML='<option value="">'+label+'</option>'
      +items.map(value=>`<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join('');
    if(items.includes(previous)) el.value=previous;
  }
}
function libraryPaginationMarkup(p) {
  if (!p || p.pages<=1) return '';
  return `<nav class="library-pagination" role="listitem" aria-label="Library result pages">
    <span>Showing ${p.from}–${p.to} of ${p.count}</span>
    <button type="button" class="secondary" data-library-page="previous"${p.page===0?' disabled':''}>Previous</button>
    <span>Page ${p.page+1} / ${p.pages}</span>
    <button type="button" class="secondary" data-library-page="next"${p.page===p.pages-1?' disabled':''}>Next</button>
  </nav>`;
}
function renderPrintLibrary({preserveScroll=false} = {}) {
  if (!libraryList) return;
  const files = Array.isArray(libraryState?.files) ? libraryState.files : [];
  const visible = librarySortAndFilter(files, libraryFilters());
  const pagination=libraryPage(visible,libraryCurrentPage,LIBRARY_PAGE_SIZE);
  libraryCurrentPage=pagination.page;
  // Selection cannot point at a filtered-out item or one on another page.
  if (librarySelectedFileId && !pagination.items.some(file=>file.id===librarySelectedFileId)) librarySelectedFileId=null;
  updateLibrarySelectionToolbar();
  if (libraryTableHead) libraryTableHead.hidden = visible.length === 0;
  if (libraryResultCount) libraryResultCount.textContent=`${visible.length} matching · ${pagination.from}–${pagination.to} shown`;
  if (librarySortSelect) librarySortSelect.value=librarySortKey;
  if (librarySortDirectionBtn) librarySortDirectionBtn.textContent=librarySortDirection==='asc' ? '↑ Ascending' : '↓ Descending';
  libraryTableHead?.querySelectorAll('[data-library-sort]').forEach(button=>{
    const active=button.dataset.librarySort===librarySortKey;
    button.classList.toggle('sorted',active);
    button.classList.toggle('sorted-asc',active && librarySortDirection==='asc');
    button.classList.toggle('sorted-desc',active && librarySortDirection==='desc');
    button.setAttribute('aria-label',`Sort by ${button.dataset.librarySortLabel || button.textContent.trim()}${active?', '+librarySortDirection:''}`);
    button.setAttribute('aria-pressed',String(active));
  });
  const bytes = files.reduce((sum, file) => sum + Number(file.size || 0), 0);
  const summary = `${files.length} file${files.length === 1 ? '' : 's'} · ${formatBytes(bytes)} stored on this controller`;
  updateSidebarCountBadge(libraryButtonCount, files.length, 'print library files');
  const scroll=preserveScroll ? libraryList.scrollTop : 0;
  if (window.__PFC_PREACT_LIBRARY__) {
    publishPrintLibraryUiState({files,visible:pagination.items,summary,query:libraryFilters().query,pagination});
  } else {
    if (librarySummary) librarySummary.textContent=summary;
    libraryList.innerHTML=pagination.items.length
      ? pagination.items.map(libraryFileMarkup).join('') + libraryPaginationMarkup(pagination)
      : `<div class="queue-empty">${files.length ? 'No library files match the current filters.' : 'No files in the Print Library yet. Add a G-code, GX or 3MF file to get started.'}</div>`;
  }
  if (preserveScroll) libraryList.scrollTop=scroll;
  else libraryList.scrollTop=0;
}

async function refreshPrintLibrary() {
  libraryState = await api('/api/library');
  renderLibraryStorage();
  libraryReadinessLastRequest = Date.now();
  libraryFacetOptions();
  renderPrintLibrary({preserveScroll:true});
  return libraryState;
}

// Printer status is live, but stored library metadata and catalogue costs
// aren't live telemetry. Only re-fetch readiness while viewing the Library.
// A trailing timer guarantees a one-off fleet change is reflected, even when
// it arrives immediately after the complete library load.
function scheduleLiveLibraryReadinessRefresh() {
  if (activeRoute !== '/library' || !libraryState.files?.length
      || libraryReadinessRefreshTimer) return;
  const delay=Math.max(0,8000-(Date.now()-libraryReadinessLastRequest));
  libraryReadinessRefreshTimer=setTimeout(()=>{
    libraryReadinessRefreshTimer=null;
    void refreshLiveLibraryReadiness();
  },delay);
}

async function refreshLiveLibraryReadiness() {
  if (activeRoute !== '/library' || libraryReadinessRequestInFlight
      || !Array.isArray(libraryState.files) || !libraryState.files.length) return;
  if (Date.now() - libraryReadinessLastRequest < 8000) return;
  libraryReadinessRequestInFlight = true;
  libraryReadinessLastRequest = Date.now();
  try {
    const payload = await api('/api/library/readiness');
    if (activeRoute !== '/library' || !Array.isArray(payload?.files)) return;
    const statusById = new Map(payload.files.map((item) => [item.id, item.readiness]));
    let changed = false;
    for (const file of libraryState.files) {
      const next = statusById.get(file.id);
      if (!next || JSON.stringify(file.readiness) === JSON.stringify(next)) continue;
      file.readiness = next;
      changed = true;
    }
    if (changed) renderPrintLibrary({preserveScroll:true});
  } catch (error) {
    // Retain the file list, selected item, filters and scrollbar on connection
    // errors. The next fleet update retries the status-only request.
    console.debug('Print Library readiness could not be refreshed:', error.message);
  } finally {
    libraryReadinessRequestInFlight = false;
  }
}

async function uploadLibraryFile(file, description = '', printerTarget = null, metadata = {}) {
  if (!(file instanceof File) || !file.size) throw new Error('Choose a file to add to the Print Library');
  if (file.size > 512 * 1024 * 1024) throw new Error('File exceeds the 512 MB upload limit');
  const notes = String(description || '').trim();
  if (notes.length > 4000) throw new Error('Print Library description must be 4000 characters or fewer');
  const response = await fetch('/api/library', {
    method:'POST',
    headers:{ 'x-file-name':encodeURIComponent(file.name), 'content-type':'application/octet-stream' },
    body:file
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `Print Library upload failed (${response.status})`);
  let stored = payload.file;
  if (stored && !stored.duplicate) {
    try {
      const updated = await api(`/api/library/${encodeURIComponent(stored.id)}`, {
        method:'PATCH',
        body:JSON.stringify({ description:notes, printerTarget, ...metadata })
      });
      stored = updated.file || stored;
    } catch (error) {
      await refreshPrintLibrary();
      throw new Error('File was uploaded, but its details could not be saved: '+error.message+'. Use Edit details to finish.');
    }
  }
  await refreshPrintLibrary();
  return stored;
}

async function updateLibraryMetadata(fileId, { description = '', printerTarget = null, filamentAssignments = undefined, category = undefined, tags = undefined, favourite = undefined, sundryCosts = undefined, lotsPerPrint = undefined } = {}) {
  const notes = String(description || '').trim();
  if (notes.length > 4000) throw new Error('Print Library description must be 4000 characters or fewer');
  const payload = await api(`/api/library/${encodeURIComponent(fileId)}`, {
    method:'PATCH',
    body:JSON.stringify({
      description:notes,
      printerTarget,
      ...(filamentAssignments !== undefined ? { filamentAssignments } : {}),
      ...(category !== undefined ? {category} : {}),
      ...(tags !== undefined ? {tags} : {}),
      ...(favourite !== undefined ? {favourite} : {}),
      ...(sundryCosts !== undefined ? {sundryCosts} : {}),
      ...(lotsPerPrint !== undefined ? {lotsPerPrint} : {})
    })
  });
  await refreshPrintLibrary();
  return payload.file;
}

function printerGroupLabel(group) {
  const count = Number(group?.printerIds?.length || group?.members?.length || 0);
  return `${group?.name || 'Unnamed group'} · ${count} printer${count === 1 ? '' : 's'}`;
}

function populateQueueGroupOptions(selected = queueAddGroup?.value || '') {
  if (!queueAddGroup) return;
  const groups = Array.isArray(printerGroupsState?.groups) ? printerGroupsState.groups : [];
  queueAddGroup.innerHTML = '<option value="">Any configured printer</option>'
    + groups
      .slice()
      .sort((a, b) => String(a.name).localeCompare(String(b.name)))
      .map((group) => `<option value="${escapeHtml(group.id)}">${escapeHtml(printerGroupLabel(group))}</option>`)
      .join('');
  if (groups.some((group) => group.id === selected)) queueAddGroup.value = selected;
}

function resetPrinterGroupForm() {
  if (window.__PFC_PREACT_PRINTER_GROUPS__) {
    window.dispatchEvent(new Event('pfc:printer-groups-editor-reset'));
    return;
  }
  printerGroupForm?.reset();
  if (printerGroupId) printerGroupId.value = '';
  if (printerGroupFormTitle) printerGroupFormTitle.textContent = 'Add printer group';
  if (printerGroupSubmit) printerGroupSubmit.textContent = 'Create group';
  printerGroupCancelEdit?.classList.add('hidden');
  if (printerGroupError) {
    printerGroupError.textContent = '';
    printerGroupError.classList.add('hidden');
  }
  renderPrinterGroupMembers();
  showLegacyPrinterGroupsTab(printerGroupsActiveTab);
}

function groupsForPrinter(printerId) {
  return (printerGroupsState.groups || []).filter((group) => (group.printerIds || []).includes(printerId));
}

function renderPrinterGroupMembers(selectedIds = null) {
  if (window.__PFC_PREACT_PRINTER_GROUPS__) return;
  if (!printerGroupMembers) return;
  const editingId = printerGroupId?.value || '';
  const editing = (printerGroupsState.groups || []).find((group) => group.id === editingId) || null;
  const selected = new Set(selectedIds || editing?.printerIds || []);
  const printers = [...fleet].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const rows = printers.length
    ? printers.map((printer, index) => {
        const otherGroups = groupsForPrinter(printer.id).filter((group) => group.id !== editingId);
        const otherNames = otherGroups.map((group) => group.name).join(', ');
        const checkboxId = `printerGroupMember-${index}`;
        return `<tr${selected.has(printer.id) ? ' class="is-selected"' : ''}>
          <td class="printer-group-member-select-col">
            <input id="${checkboxId}" type="checkbox" class="printer-group-member-checkbox"
              value="${escapeHtml(printer.id)}" data-printer-group-member
              aria-label="Select ${escapeHtml(printer.name)}"${selected.has(printer.id) ? ' checked' : ''}>
          </td>
          <td><label class="printer-group-member-name" for="${checkboxId}">${escapeHtml(printer.name)}</label></td>
          <td>${escapeHtml([printer.manufacturer, printer.model].filter(Boolean).join(' ') || '—')}</td>
          <td class="printer-group-member-groups">${otherNames ? escapeHtml(otherNames) : '—'}</td>
        </tr>`;
      }).join('')
    : '<tr><td class="printer-group-members-empty" colspan="4">No printers are configured.</td></tr>';
  printerGroupMembers.innerHTML = `<table class="printer-group-members-table">
    <thead><tr><th scope="col" class="printer-group-member-select-col">Select</th>
      <th scope="col">Printer</th><th scope="col">Model</th><th scope="col">Other groups</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function printerGroupsViewModel() {
  return [...(printerGroupsState.groups || [])]
    .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .map((group) => {
      const members = (group.members || [])
        .map((member) => String(member.printerName || ''))
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b));
      const count = Number(group.printerIds?.length || 0);
      return {
        id:String(group.id || ''),
        name:String(group.name || ''),
        members,
        countLabel:`${count} printer${count === 1 ? '' : 's'}`,
        printerIds:[...(group.printerIds || [])]
      };
    });
}

function publishPrinterGroupsUiState() {
  if (!window.__PFC_PREACT_PRINTER_GROUPS__) return;
  const detail = {
    groups:printerGroupsViewModel(),
    printers:[...fleet].sort((a,b) => String(a.name).localeCompare(String(b.name))).map((printer) => ({
      id:String(printer.id), name:String(printer.name || ''),
      manufacturer:String(printer.manufacturer || ''), model:String(printer.model || '')
    }))
  };
  window.__PFC_PRINTER_GROUPS_UI_STATE__ = detail;
  window.dispatchEvent(new CustomEvent('pfc:printer-groups-ui-state', { detail }));
}

function renderPrinterGroups() {
  // The Preact Create tab deliberately does not mount the existing-group list.
  // Publish cache changes before checking for the legacy list node.
  if (window.__PFC_PREACT_PRINTER_GROUPS__) {
    publishPrinterGroupsUiState();
    return;
  }
  if (!printerGroupsList) return;
  const groups = [...(printerGroupsState.groups || [])].sort((a, b) => String(a.name).localeCompare(String(b.name)));
  printerGroupsList.innerHTML = groups.length
    ? groups.map((group) => {
        const members = (group.members || []).map((member) => member.printerName).sort((a, b) => String(a).localeCompare(String(b)));
        return `<article class="printer-group-card" data-printer-group-card="${escapeHtml(group.id)}">
          <div class="printer-group-card-main">
            <div class="printer-group-card-title"><strong>${escapeHtml(group.name)}</strong><span>${group.printerIds?.length || 0} printer${Number(group.printerIds?.length || 0) === 1 ? '' : 's'}</span></div>
            <div class="printer-group-card-members">${members.length ? members.map((name) => `<span>${escapeHtml(name)}</span>`).join('') : '<span class="subtle">No printers assigned</span>'}</div>
          </div>
          <div class="mini-actions">
            <button type="button" class="secondary" data-printer-group-edit="${escapeHtml(group.id)}">Edit</button>
            <button type="button" class="danger" data-printer-group-delete="${escapeHtml(group.id)}">Delete</button>
          </div>
        </article>`;
      }).join('')
    : '<div class="queue-empty">No printer groups configured. Use the Create group tab to add your first group.</div>';
}

async function loadPrinterGroups({ preserveForm = false } = {}) {
  const previousDashboardGroup = dashboardGroupId;
  const selectedGroup = queueAddGroup?.value || '';
  printerGroupsState = await api('/api/printer-groups');
  populateQueueGroupOptions(selectedGroup);
  populateDashboardGroupFilterOptions();
  renderSummary();
  applyDashboardFilter();
  renderPrinterGroups();
  if (activeRoute === '/queue') renderPrintQueue();
  if (!preserveForm) renderPrinterGroupMembers();
  window.dispatchEvent(new CustomEvent('pfc:printer-groups-changed', { detail:printerGroupsState }));
  if (previousDashboardGroup) void loadDashboardHistory();
  return printerGroupsState;
}

// The Preact editor performs mutations; this bridge refreshes the shared
// controller cache, dashboard group filter and queue selectors exactly once.
window.addEventListener('pfc:printer-groups-reload', (event) => {
  loadPrinterGroups({preserveForm:true}).then(
    () => event.detail?.resolve?.(),
    (error) => event.detail?.reject?.(error)
  );
});

async function queueLibraryFile(libraryFileId, options = {}, quantity = 1, priority = 'normal', groupId = null) {
  if (!libraryFileId) throw new Error('Choose a Print Library file to queue');
  const result = await api('/api/queue', {
    method:'POST',
    body:JSON.stringify({
      assignmentMode:'automatic',
      libraryFileId,
      quantity,
      priority,
      groupId:groupId || null,
      options
    })
  });
  queueState = result.queue || queueState;
  renderPrintQueue();
  await refreshPrintLibrary().catch(() => {});
  return result.job;
}

function openQueueAddDialog(libraryFile = null) {
  queueAddLibraryFile = libraryFile || null;
  queueAddForm?.reset();
  populateQueueGroupOptions();
  if (queueAddStatus) queueAddStatus.textContent = '';
  if (queueAddError) {
    queueAddError.textContent = '';
    queueAddError.classList.add('hidden');
  }
  queueAddFileField?.classList.toggle('hidden', Boolean(queueAddLibraryFile));
  queueAddPrinterTargetField?.classList.toggle('hidden', Boolean(queueAddLibraryFile));
  queueAddPrinterTargetHelp?.classList.toggle('hidden', Boolean(queueAddLibraryFile));
  queueAddDescriptionField?.classList.toggle('hidden', Boolean(queueAddLibraryFile));
  if (queueAddFileInput) queueAddFileInput.required = !queueAddLibraryFile;
  if (queueAddPrinterTargetInput && queueAddLibraryFile) queueAddPrinterTargetInput.value = '';
  if (queueAddDescriptionInput && queueAddLibraryFile) queueAddDescriptionInput.value = '';
  if (queueAddSelectedFile) {
    queueAddSelectedFile.classList.toggle('hidden', !queueAddLibraryFile);
    queueAddSelectedFile.innerHTML = queueAddLibraryFile
      ? `<strong>Print Library file</strong><div>${escapeHtml(queueAddLibraryFile.fileName)}</div><div class="field-help">${escapeHtml(libraryRequirementSummary(queueAddLibraryFile))}</div>${queueAddLibraryFile.printerTarget ? `<div class="field-help">Printer: ${escapeHtml(printerTargetLabel(queueAddLibraryFile.printerTarget))}</div>` : ''}`
      : '';
  }
  queueAddDialog?.showModal();
}

async function addPrintQueueJob(printer, fileName, options = {}) {
  const result = await api('/api/queue', {
    method:'POST',
    body: JSON.stringify({ printerId:printer.id, fileName, options })
  });
  queueState = result.queue || queueState;
  renderPrintQueue();
  return result.job;
}

async function stageAutomaticQueueFile(file, options = {}, quantity = 1, priority = 'normal', description = '', printerTarget = null, groupId = null) {
  const libraryFile = await uploadLibraryFile(file, description, printerTarget);
  return queueLibraryFile(libraryFile.id, options, quantity, priority, groupId);
}

function selectedPrinters() {
  return fleet.filter((printer) => selectedPrinterIds.has(printer.id));
}

function updateBatchUi() {
  for (const id of [...selectedPrinterIds]) {
    if (!fleet.some((printer) => printer.id === id)) selectedPrinterIds.delete(id);
  }
  fleetEl.classList.toggle('selection-mode', selectionMode);
  batchToolbar.classList.toggle('hidden', !selectionMode);
  // Fallback controls stay accessible without the Preact bundle. Preact reads
  // the same transient selection state from pfc:dashboard-state below.
  if (!window.__PFC_PREACT_DASHBOARD__ && farmOperationsToggle) {
    farmOperationsToggle.setAttribute('aria-checked', String(selectionMode));
    farmOperationsToggle.setAttribute('aria-label', selectionMode ? 'Disable farm operations' : 'Enable farm operations');
    farmOperationsToggle.disabled = batchBusy;
    const label = farmOperationsToggle.querySelector('.ui-switch-label');
    if (label) label.textContent = selectionMode ? 'On' : 'Off';
  }
  batchSelectedCount.textContent = String(selectedPrinterIds.size);

  if (window.__PFC_PREACT_FLEET__) {
    publishDashboardPrinterState();
  } else {
    for (const card of fleetEl.querySelectorAll('[data-printer-card]')) {
      const selected = selectedPrinterIds.has(card.dataset.printerCard);
      card.classList.toggle('selected', selected);
      const checkbox = card.querySelector('[data-printer-select]');
      if (checkbox) checkbox.checked = selected;
    }
  }

  batchToolbar.querySelectorAll('[data-batch-open],[data-batch-direct]').forEach((button) => {
    button.disabled = batchBusy || selectedPrinterIds.size === 0;
  });
  publishDashboardUiState();
}

function setSelectionMode(enabled) {
  selectionMode = Boolean(enabled);
  if (!selectionMode) {
    selectedPrinterIds.clear();
    batchResult.textContent = '';
    batchResult.classList.remove('has-errors');
    batchResult.removeAttribute('title');
  }
  updateBatchUi();
}

function togglePrinterSelection(id, selected) {
  if (selected) selectedPrinterIds.add(id);
  else selectedPrinterIds.delete(id);
  updateBatchUi();
}

function cardMarkup(printer) {
  return `<article class="card" data-printer-card="${escapeHtml(printer.id)}" draggable="false">
    <div class="card-head">
      <div class="card-title-area">
        <label class="printer-select" title="Select printer"><input type="checkbox" data-printer-select aria-label="Select ${escapeHtml(printer.name)}"><span></span></label>
        <div><h3 data-name></h3><div class="subtle" data-host></div></div>
      </div>
      <div class="card-head-actions">
        <div class="reorder-controls" aria-label="Reorder printer">
          <button type="button" class="reorder-button" data-move-earlier title="Move earlier" aria-label="Move printer earlier">←</button>
          <span class="drag-handle" data-drag-handle title="Drag to reorder" aria-label="Drag to reorder" role="button" tabindex="0">⋮⋮</span>
          <button type="button" class="reorder-button" data-move-later title="Move later" aria-label="Move printer later">→</button>
        </div>
        ${maintenanceIconMarkup(printer, '', true)}
        <div class="badge" data-printer-state></div>
      </div>
    </div>
    <div class="printer-image-slot" data-printer-image-slot></div>
    <div class="bed-level-strip hidden" data-bed-level-strip>
      <div><strong data-bed-level-title>PRINTER ACTIVITY</strong><span data-bed-level-summary></span></div>
    </div>
    <div class="license-strip hidden" data-license-strip>
      <div><strong data-license-title></strong><span data-license-summary></span></div>
      <button type="button" class="secondary" data-license-slot-toggle></button>
    </div>
    <div class="preheat-strip hidden" data-preheat-strip>
      <div><strong>CHAMBER PREHEAT</strong><span data-preheat-summary></span></div>
      <button type="button" class="preheat-stop" data-stop-preheat>Stop</button>
    </div>
    <div class="bed-clearance-strip hidden" data-bed-clearance-strip>
      <div><strong>BED CLEARANCE REQUIRED</strong><span data-bed-clearance-summary></span></div>
      <button type="button" class="secondary" data-bed-cleared-card>Bed cleared</button>
    </div>
    <div class="card-body">
      <div class="job"><span class="job-name" data-job-name></span><b data-progress-value>0%</b></div>
      <div class="progress"><span data-progress-bar></span></div>
      <div class="metrics">
        <div class="metric"><span data-nozzle-label>Nozzle</span><b data-nozzle>—</b></div>
        <div class="metric"><span>Bed</span><b data-bed>—</b></div>
        <div class="metric"><span>Layer</span><b data-layer>—</b></div>
        <div class="metric"><span>Remaining</span><b data-remaining>—</b></div>
      </div>
      <div class="health-line"><span data-last-seen></span><span data-latency></span></div>
    </div>
    <div class="card-footer">
      <div class="card-footer-actions">
        <button type="button" class="secondary card-job-control hidden" data-card-job-control></button>
        <button type="button" class="secondary" data-open="${escapeHtml(printer.id)}">Open printer</button>
      </div>
      <div class="card-error hidden" data-card-error></div>
    </div>
  </article>`;
}

const MAX_DASHBOARD_FILAMENT_SWATCHES = 4;

function dashboardFilamentSources(printer) {
  const status = printer?.status || {};
  const adapterType = String(printer?.adapterType || '').trim().toLowerCase();

  if (adapterType === 'bambu-lab' && Array.isArray(status.materialSources) && status.materialSources.length) {
    return status.materialSources
      .filter((source) => source && source.present !== false && (source.present === true || source.material || source.color || source.colorFamily))
      .map((source, position) => ({
        key:`source:${source.protocolIndex ?? position}`,
        label:String(source.label || `Filament source ${position + 1}`),
        material:String(source.material || '').trim(),
        color:materialSwatchColor(source),
        colorText:filamentColorDisplayText(source) || 'Colour unknown',
        origin:'Printer reported'
      }));
  }

  const tools = Array.isArray(status.tools) ? status.tools : [];
  return tools
    .filter((tool) => {
      const filament = tool?.filament;
      if (!filament || filament.present === false) return false;
      return filament.present === true
        || Boolean(filament.materialSource)
        || Boolean(filament.material)
        || Boolean(filament.color)
        || Boolean(filament.colorFamily);
    })
    .map((tool, position) => {
      const filament = tool.filament || {};
      const origin = filament.materialSource === 'manual'
        ? 'Controller assigned'
        : filament.materialSource === 'rfid'
          ? 'RFID detected'
          : 'Printer reported';
      return {
        key:`tool:${tool.index ?? position}`,
        label:`T${tool.index ?? position}`,
        material:filamentMaterialName(filament),
        color:materialSwatchColor(filament),
        colorText:filamentColorDisplayText(filament) || 'Colour unknown',
        origin
      };
    });
}

function dashboardFilamentTooltip(source) {
  return [source.label, source.material, source.colorText, source.origin].filter(Boolean).join(' · ');
}

function updateDashboardFilamentOverlay(card, printer) {
  const slot = card.querySelector('[data-printer-image-slot]');
  if (!slot) return;

  let overlay = slot.querySelector('[data-dashboard-filaments]');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.className = 'dashboard-filament-overlay hidden';
    overlay.dataset.dashboardFilaments = '';
    overlay.setAttribute('aria-label', 'Loaded filament colours');
    slot.appendChild(overlay);
  }

  const sources = dashboardFilamentSources(printer);
  const signature = JSON.stringify(sources.map((source) => [source.key, source.color, source.material, source.colorText, source.origin]));
  if (overlay.dataset.signature === signature) return;
  overlay.dataset.signature = signature;

  if (!sources.length) {
    overlay.innerHTML = '';
    overlay.classList.add('hidden');
    return;
  }

  const visible = sources.slice(0, MAX_DASHBOARD_FILAMENT_SWATCHES);
  const extra = Math.max(0, sources.length - visible.length);
  overlay.innerHTML = visible.map((source) => {
    const tooltip = dashboardFilamentTooltip(source);
    const colorStyle = source.color ? ` style="background:${escapeHtml(source.color)}"` : '';
    return `<span class="dashboard-filament-swatch${source.color ? '' : ' unknown'}" role="img" aria-label="${escapeHtml(tooltip)}" title="${escapeHtml(tooltip)}"${colorStyle}></span>`;
  }).join('') + (extra ? `<span class="dashboard-filament-more" title="${extra} more loaded filament source${extra === 1 ? '' : 's'}">+${extra}</span>` : '');
  overlay.classList.remove('hidden');
}

function updateDashboardPrinterImage(card, printer) {
  const slot = card.querySelector('[data-printer-image-slot]');
  if (!slot) return;

  const imageKey = dashboardPrinterImageKey(printer);
  const modelLabel = printerModelLabel(printer) || printer.name || '3D printer';
  if (!imageKey) {
    if (slot.dataset.modelKey === 'fallback' && slot.dataset.modelLabel === modelLabel) return;
    slot.dataset.modelKey = 'fallback';
    slot.dataset.modelLabel = modelLabel;
    slot.innerHTML = `<div class="printer-model-fallback"><span>3D PRINTER</span><strong>${escapeHtml(modelLabel)}</strong></div>`;
    return;
  }

  if (slot.dataset.modelKey === imageKey) return;
  slot.dataset.modelKey = imageKey;
  slot.dataset.modelLabel = modelLabel;
  slot.innerHTML = `<img class="printer-model-image" src="/assets/printers/${escapeHtml(imageKey)}.webp" alt="${escapeHtml(modelLabel)}" draggable="false">`;
}

function updateCard(card, printer) {
  const s = printer.status;
  const state = stateName(printer);
  const progress = Math.round(s?.progress || 0);
  card.querySelector('[data-name]').textContent = printer.name;
  const modelLabel = printerModelLabel(printer);
  card.querySelector('[data-host]').textContent = `${printer.host}${modelLabel ? ` · ${modelLabel}` : ''}`;
  updateMaintenanceIcon(card, printer);
  const badge = card.querySelector('[data-printer-state]');
  badge.textContent = state;
  badge.className = `badge ${state.toLowerCase()}`;
  const rawState = rawStateName(printer);
  badge.title = rawState.toLowerCase() !== state.toLowerCase() ? `Printer reports ${rawState}` : '';
  card.querySelector('[data-job-name]').textContent = s?.fileName || (printer.online ? 'No active job' : 'Printer offline');
  card.querySelector('[data-progress-value]').textContent = `${progress}%`;
  card.querySelector('[data-progress-bar]').style.width = `${progress}%`;
  const activeTool = s?.activeTool != null && Number.isInteger(Number(s.activeTool)) ? Number(s.activeTool) : null;
  card.querySelector('[data-nozzle-label]').textContent = activeTool !== null && printer.capabilities?.toolTemperatures ? `Active T${activeTool}` : 'Nozzle';
  card.querySelector('[data-nozzle]').textContent = s ? `${s.nozzle.actual.toFixed(0)} / ${s.nozzle.target.toFixed(0)} °C` : '—';
  card.querySelector('[data-bed]').textContent = s ? `${s.bed.actual.toFixed(0)} / ${s.bed.target.toFixed(0)} °C` : '—';
  card.querySelector('[data-layer]').textContent = s && s.totalLayers ? `${s.currentLayer} / ${s.totalLayers}` : '—';
  card.querySelector('[data-remaining]').textContent = formatDuration(s?.remainingSeconds);
  card.querySelector('[data-last-seen]').textContent = printer.online ? `Seen ${formatLastSeen(printer.lastSeen)}` : `Last seen ${formatLastSeen(printer.lastSeen)}`;
  card.querySelector('[data-latency]').textContent = printer.latencyMs != null ? `${printer.latencyMs} ms` : '';
  const activityStatus = printerActivityStatus(printer);
  const activityStrip = card.querySelector('[data-bed-level-strip]');
  const showCardActivity = activityStatus.active && activityStatus.kind !== 'chamber-preheat';
  activityStrip?.classList.toggle('hidden', !showCardActivity);
  if (showCardActivity) {
    const title = activityStrip.querySelector('[data-bed-level-title]');
    const summary = card.querySelector('[data-bed-level-summary]');
    if (title) title.textContent = activityStatus.title;
    if (summary) summary.textContent = activityStatus.text;
  }
  const licenseStrip = card.querySelector('[data-license-strip]');
  const showLicenseSlots = Boolean(licenseState?.enforcementEnabled && licenseState?.overLimit && !printer.simulated);
  licenseStrip?.classList.toggle('hidden', !showLicenseSlots);
  card.classList.toggle('license-inactive', printer.licenseActive === false);
  if (showLicenseSlots && licenseStrip) {
    const active = printer.licenseActive !== false;
    const title = licenseStrip.querySelector('[data-license-title]');
    const summary = licenseStrip.querySelector('[data-license-summary]');
    const button = licenseStrip.querySelector('[data-license-slot-toggle]');
    if (title) title.textContent = active ? 'LICENCE SLOT ACTIVE' : 'INACTIVE — LICENCE LIMIT';
    if (summary) summary.textContent = active
      ? 'This printer may receive new controller commands.'
      : 'Monitoring remains available, but new jobs and control commands are blocked.';
    if (button) {
      button.textContent = active ? 'Release slot' : 'Use licence slot';
      button.dataset.licenseSlotToggle = active ? 'off' : 'on';
      button.disabled = !active && Number(licenseState?.slotsRemaining || 0) <= 0;
      button.title = button.disabled ? 'Release a licence slot from another printer first' : '';
    }
  }
  const selector = card.querySelector('[data-printer-select]');
  if (selector) {
    selector.disabled = printer.licenseActive === false;
    if (selector.disabled && selector.checked) {
      selector.checked = false;
      selectedPrinterIds.delete(printer.id);
    }
  }

  const jobControl = card.querySelector('[data-card-job-control]');
  if (jobControl) {
    const status = String(s?.status || '').toLowerCase();
    const paused = status === 'pause' || status === 'paused';
    const printing = ['printing', 'print', 'running'].includes(status);
    const canControlJob = Boolean(printer.online && printer.capabilities?.jobControl && printer.licenseActive !== false && (printing || paused));
    jobControl.classList.toggle('hidden', !canControlJob);
    if (canControlJob) {
      jobControl.dataset.cardJobControl = paused ? 'resume' : 'pause';
      jobControl.textContent = paused ? 'Resume' : 'Pause';
      jobControl.classList.toggle('positive', paused);
      jobControl.classList.toggle('attention', !paused);
      jobControl.classList.remove('secondary');
      jobControl.title = paused ? 'Resume the current print' : 'Pause the current print';
      jobControl.disabled = false;
    } else {
      jobControl.dataset.cardJobControl = '';
      jobControl.disabled = true;
    }
  }

  const error = card.querySelector('[data-card-error]');
  error.textContent = printer.error || '';
  error.classList.toggle('hidden', !printer.error || printer.online);
  const preheat = printer.chamberPreheat;
  const preheatStrip = card.querySelector('[data-preheat-strip]');
  preheatStrip.classList.toggle('hidden', !preheat?.active);
  if (preheat?.active) {
    const target = preheat.heatSource === 'chamber'
      ? `${Number(preheat.chamberTemperature).toFixed(0)} °C chamber`
      : `${Number(preheat.bedTemperature).toFixed(0)} °C bed`;
    card.querySelector('[data-preheat-summary]').textContent = `${target} · ${formatCountdown(preheatRemainingSeconds(preheat))} remaining`;
  }
  const clearance = queueBedClearance(printer.id);
  const clearanceStrip = card.querySelector('[data-bed-clearance-strip]');
  clearanceStrip?.classList.toggle('hidden', !clearance);
  if (clearance) {
    const summary = card.querySelector('[data-bed-clearance-summary]');
    if (summary) {
      const outcome = String(clearance.jobStatus || '').toLowerCase() === 'cancelled' ? 'cancelled' : 'finished';
      summary.textContent = `${clearance.fileName} ${outcome} · queue paused`;
    }
  }
  updateDashboardPrinterImage(card, printer);
  updateDashboardFilamentOverlay(card, printer);
}

function dashboardTemperatureText(temperature) {
  const actual = Number(temperature?.actual);
  const target = Number(temperature?.target);
  return Number.isFinite(actual) && Number.isFinite(target)
    ? `${actual.toFixed(0)} / ${target.toFixed(0)} °C`
    : '—';
}

function dashboardPrinterViewModel(printer, sortOrder = null) {
  const status = printer?.status || null;
  const state = stateName(printer);
  const rawState = rawStateName(printer);
  const progress = Math.max(0, Math.min(100, Math.round(Number(status?.progress || 0))));
  const modelLabel = printerModelLabel(printer);
  const maintenanceState = printerMaintenanceState(printer);
  const maintenanceText = maintenanceStatusText(printer);
  const activityStatus = printerActivityStatus(printer);
  const showCardActivity = Boolean(activityStatus.active && activityStatus.kind !== 'chamber-preheat');
  const showLicenseSlots = Boolean(licenseState?.enforcementEnabled && licenseState?.overLimit && !printer.simulated);
  const licenceActive = printer.licenseActive !== false;
  const printerSelected = selectedPrinterIds.has(printer.id) && licenceActive;
  const preheat = printer.chamberPreheat;
  const clearance = queueBedClearance(printer.id);
  const activeTool = status?.activeTool != null && Number.isInteger(Number(status.activeTool))
    ? Number(status.activeTool)
    : null;
  const jobStatus = String(status?.status || '').toLowerCase();
  const paused = jobStatus === 'pause' || jobStatus === 'paused';
  const printing = ['printing', 'print', 'running'].includes(jobStatus);
  const canControlJob = Boolean(printer.online && printer.capabilities?.jobControl && licenceActive && (printing || paused));
  const filamentSources = dashboardFilamentSources(printer);
  const visibleFilaments = filamentSources.slice(0, MAX_DASHBOARD_FILAMENT_SWATCHES).map((source) => ({
    key:source.key,
    color:source.color || '',
    tooltip:dashboardFilamentTooltip(source)
  }));
  const preheatTarget = preheat?.active
    ? (preheat.heatSource === 'chamber'
      ? `${Number(preheat.chamberTemperature).toFixed(0)} °C chamber`
      : `${Number(preheat.bedTemperature).toFixed(0)} °C bed`)
    : '';
  const clearanceOutcome = String(clearance?.jobStatus || '').toLowerCase() === 'cancelled' ? 'cancelled' : 'finished';

  return {
    id:String(printer.id || ''),
    name:String(printer.name || ''),
    hostText:`${printer.host || ''}${modelLabel ? ` · ${modelLabel}` : ''}`,
    visible:matchesDashboardGroup(printer) && matchesDashboardFilter(printer),
    selected:printerSelected,
    selectionDisabled:!licenceActive,
    sortOrder:sortOrder?.get(printer.id) ?? null,
    state,
    stateClass:String(state || '').toLowerCase(),
    badgeTitle:String(rawState || '').toLowerCase() !== String(state || '').toLowerCase() ? `Printer reports ${rawState}` : '',
    maintenance:{
      state:maintenanceState,
      actionText:`Open maintenance for ${printer.name}. ${maintenanceText}`
    },
    image:{
      key:dashboardPrinterImageKey(printer),
      label:modelLabel || printer.name || '3D printer'
    },
    filaments:{
      sources:visibleFilaments,
      extra:Math.max(0, filamentSources.length - visibleFilaments.length)
    },
    activity:{
      visible:showCardActivity,
      title:showCardActivity ? activityStatus.title : 'PRINTER ACTIVITY',
      summary:showCardActivity ? activityStatus.text : ''
    },
    licence:{
      visible:showLicenseSlots,
      inactive:!licenceActive,
      title:showLicenseSlots ? (licenceActive ? 'LICENCE SLOT ACTIVE' : 'INACTIVE — LICENCE LIMIT') : '',
      summary:showLicenseSlots
        ? (licenceActive
          ? 'This printer may receive new controller commands.'
          : 'Monitoring remains available, but new jobs and control commands are blocked.')
        : '',
      toggleText:showLicenseSlots ? (licenceActive ? 'Release slot' : 'Use licence slot') : '',
      toggleValue:showLicenseSlots ? (licenceActive ? 'off' : 'on') : '',
      toggleDisabled:Boolean(showLicenseSlots && !licenceActive && Number(licenseState?.slotsRemaining || 0) <= 0),
      toggleTitle:showLicenseSlots && !licenceActive && Number(licenseState?.slotsRemaining || 0) <= 0
        ? 'Release a licence slot from another printer first'
        : ''
    },
    preheat:{
      visible:Boolean(preheat?.active),
      summary:preheat?.active ? `${preheatTarget} · ${formatCountdown(preheatRemainingSeconds(preheat))} remaining` : ''
    },
    clearance:{
      visible:Boolean(clearance),
      summary:clearance ? `${clearance.fileName} ${clearanceOutcome} · queue paused` : ''
    },
    jobName:status?.fileName || (printer.online ? 'No active job' : 'Printer offline'),
    progress,
    progressText:`${progress}%`,
    nozzleLabel:activeTool !== null && printer.capabilities?.toolTemperatures ? `Active T${activeTool}` : 'Nozzle',
    nozzle:dashboardTemperatureText(status?.nozzle),
    bed:dashboardTemperatureText(status?.bed),
    layer:status?.totalLayers ? `${status.currentLayer} / ${status.totalLayers}` : '—',
    remaining:formatDuration(status?.remainingSeconds),
    lastSeen:printer.online ? `Seen ${formatLastSeen(printer.lastSeen)}` : `Last seen ${formatLastSeen(printer.lastSeen)}`,
    latency:printer.latencyMs != null ? `${printer.latencyMs} ms` : '',
    jobControl:{
      visible:canControlJob,
      action:canControlJob ? (paused ? 'resume' : 'pause') : '',
      text:canControlJob ? (paused ? 'Resume' : 'Pause') : '',
      title:canControlJob ? (paused ? 'Resume the current print' : 'Pause the current print') : '',
      className:canControlJob
        ? `card-job-control ${paused ? 'positive' : 'attention'}`
        : 'secondary card-job-control hidden'
    },
    error:String(printer.error || ''),
    errorVisible:Boolean(printer.error && !printer.online)
  };
}

function publishDashboardPrinterState() {
  if (!window.__PFC_PREACT_FLEET__ || reorderInProgress) return;

  for (const printer of fleet) {
    if (printer.licenseActive === false) selectedPrinterIds.delete(printer.id);
  }

  const sortOrder = dashboardTableOrderMap();
  const detail = {
    printers:fleet.map((printer) => dashboardPrinterViewModel(printer, sortOrder))
  };
  window.__PFC_DASHBOARD_FLEET_STATE__ = detail;
  window.dispatchEvent(new CustomEvent('pfc:dashboard-fleet-state', { detail }));
}

function updatePrinterMap() {
  printerMap.update(printerMapTiles(fleet, queueState, alertsSummaryState.attentionPrinterIds, alertsSummaryState.attentionPrinterTimes));
}

function reconcileFleet() {
  if (activeRoute === '/printer-map') updatePrinterMap();
  emptyEl.classList.toggle('hidden', fleet.length !== 0);
  fleetEl.classList.toggle('hidden', fleet.length === 0);
  renderSummary();

  if (window.__PFC_PREACT_FLEET__) {
    publishDashboardPrinterState();
  } else {
    const wanted = new Set(fleet.map((printer) => printer.id));
    for (const card of fleetEl.querySelectorAll('[data-printer-card]')) {
      if (!wanted.has(card.dataset.printerCard)) {
        card.remove();
      }
    }

    for (const [index, printer] of fleet.entries()) {
      let card = fleetEl.querySelector(`[data-printer-card="${CSS.escape(printer.id)}"]`);
      if (!card) {
        fleetEl.insertAdjacentHTML('beforeend', cardMarkup(printer));
        card = fleetEl.lastElementChild;
      }
      updateCard(card, printer);

      // Do not detach/reinsert cards on every live fleet event. Moving a button's
      // card between pointerdown and click can cause browsers to drop the click,
      // making Open printer appear intermittently unresponsive. Only move a card
      // when its actual fleet order differs from the DOM.
      if (!reorderInProgress) {
        const cardAtIndex = fleetEl.querySelectorAll('[data-printer-card]')[index];
        if (cardAtIndex !== card) fleetEl.insertBefore(card, cardAtIndex || null);
      }
    }
  }

  applyDashboardFilter();
  updateBatchUi();
  updateOpenPrinterTelemetry();
}

function dashboardOrderIds() {
  return [...fleetEl.querySelectorAll('[data-printer-card]')].map((card) => card.dataset.printerCard);
}

async function persistDashboardOrder() {
  const printerIds = dashboardOrderIds();
  if (printerIds.length !== fleet.length) return;
  try {
    await api('/api/printers/order', { method:'PUT', body: JSON.stringify({ printerIds }) });
    const order = new Map(printerIds.map((id, index) => [id, index]));
    fleet.sort((a, b) => (order.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.id) ?? Number.MAX_SAFE_INTEGER));
    publishDashboardPrinterState();
  } catch (error) {
    console.error('Could not save printer order', error);
    await loadInitialFleet();
  }
}

function queueDashboardOrderSave(delay = 0) {
  if (reorderSaveTimer) clearTimeout(reorderSaveTimer);
  reorderSaveTimer = setTimeout(() => {
    reorderSaveTimer = null;
    persistDashboardOrder();
  }, delay);
}

function movePrinterCard(card, direction) {
  if (!card) return;
  const sibling = direction < 0 ? card.previousElementSibling : card.nextElementSibling;
  if (!sibling) return;
  reorderInProgress = true;
  if (direction < 0) fleetEl.insertBefore(card, sibling);
  else fleetEl.insertBefore(sibling, card);
  reorderInProgress = false;
  queueDashboardOrderSave();
}

function cardBeforePointer(container, x, y, draggingCard) {
  const cards = [...container.querySelectorAll('[data-printer-card]')].filter((card) => card !== draggingCard);
  let best = null;
  let bestScore = Infinity;
  for (const card of cards) {
    const rect = card.getBoundingClientRect();
    const rowDistance = Math.abs(y - (rect.top + rect.height / 2));
    const colDistance = Math.abs(x - (rect.left + rect.width / 2));
    const score = rowDistance * 4 + colDistance;
    const before = y < rect.top + rect.height / 2 || (Math.abs(y - (rect.top + rect.height / 2)) < rect.height * .28 && x < rect.left + rect.width / 2);
    if (score < bestScore) {
      bestScore = score;
      best = { card, before };
    }
  }
  return best;
}

async function loadInitialFleet() {
  try {
    const result = await api('/api/fleet');
    fleet = result.printers || [];
    queueState = result.queue || queueState;
    setAlertsSummary(result.alerts || alertsSummaryState);
    setControllerVersion(result.version);
    setControllerLicense(result.license);
    reconcileFleet();
    renderPrintQueue();
  } catch (error) {
    console.error(error);
  }
}

function connectLiveUpdates() {
  if (eventSource) eventSource.close();
  setLiveState('connecting');
  eventSource = new EventSource('/api/events');
  eventSource.addEventListener('open', () => setLiveState('live'));
  eventSource.addEventListener('fleet', (event) => {
    try {
      const payload = JSON.parse(event.data);
      fleet = payload.printers || [];
      queueState = payload.queue || queueState;
      setAlertsSummary(payload.alerts || alertsSummaryState);
      setControllerVersion(payload.version);
      setControllerLicense(payload.license);
      reconcileFleet();
      renderPrintQueue();
      setLiveState('live');
      scheduleLiveLibraryReadinessRefresh();
    } catch (error) {
      console.error('Bad fleet event', error);
    }
  });
  eventSource.addEventListener('error', () => setLiveState('offline'));
}


function adapterDefinition(type) {
  return adapters.find((adapter) => adapter.type === type) || null;
}

function renderAdapterFields(type, values = {}) {
  const definition = adapterDefinition(type);
  const fields = definition?.configFields || [];
  adapterFields.innerHTML = fields.map((field) => {
    const value = values[field.name] ?? field.defaultValue ?? '';
    const help = field.help ? `<div class="field-help">${escapeHtml(field.help)}</div>` : '';
    if (field.type === 'select' && Array.isArray(field.options)) {
      const attrs = [`name="${escapeHtml(field.name)}"`, field.required ? 'required' : ''].filter(Boolean).join(' ');
      const options = field.options.map((item) => {
        const option = item && typeof item === 'object' ? item : { value:item, label:item };
        return `<option value="${escapeHtml(option.value)}"${String(option.value) === String(value) ? ' selected' : ''}>${escapeHtml(option.label ?? option.value)}</option>`;
      }).join('');
      return `<label>${escapeHtml(field.label || field.name)}<select ${attrs}>${options}</select></label>${help}`;
    }
    const inputType = field.secret ? 'password' : (field.type || 'text');
    const attrs = [
      `name="${escapeHtml(field.name)}"`,
      `type="${escapeHtml(inputType)}"`,
      field.required ? 'required' : '',
      field.placeholder ? `placeholder="${escapeHtml(field.placeholder)}"` : '',
      field.min !== undefined ? `min="${escapeHtml(field.min)}"` : '',
      field.max !== undefined ? `max="${escapeHtml(field.max)}"` : '',
      value !== '' ? `value="${escapeHtml(value)}"` : ''
    ].filter(Boolean).join(' ');
    return `<label>${escapeHtml(field.label || field.name)}<input ${attrs}></label>${help}`;
  }).join('');
  if (type === 'bambu-lab') {
    const model = adapterFields.querySelector('[name="model"]');
    const cameraPort = adapterFields.querySelector('[name="cameraPort"]');
    model?.addEventListener('change', () => {
      if (!cameraPort || !['322','6000'].includes(cameraPort.value)) return;
      cameraPort.value = model.value.trim().toUpperCase() === 'X1C' ? '322' : '6000';
    });
  }
}

async function loadAdapters() {
  try {
    const result = await api('/api/adapters');
    adapters = result.adapters || [];
    adapterTypeSelect.innerHTML = adapters.map((adapter) => {
      const label = adapter.label || adapter.type;
      const displayLabel = adapter.experimental ? `${label} (Experimental)` : label;
      return `<option value="${escapeHtml(adapter.type)}">${escapeHtml(displayLabel)}</option>`;
    }).join('');
    if (!adapterTypeSelect.value && adapters.length) adapterTypeSelect.value = adapters[0].type;
    renderAdapterFields(adapterTypeSelect.value);
    populateLibraryPrinterTargetOptions();
  } catch (error) {
    adapters = [];
    adapterTypeSelect.innerHTML = '<option value="flashforge-ad5m">FlashForge Adventurer 5M family</option>';
    renderAdapterFields('flashforge-ad5m');
    populateLibraryPrinterTargetOptions();
    console.error('Could not load printer adapters', error);
  }
}

function virtualPrinterAlreadyAdded(virtualPrinter) {
  const settings = virtualPrinter?.controllerSettings || {};
  if (!settings.adapterType || !settings.host) return false;
  const portNames = {
    'flashforge-ad5m':['httpPort','tcpPort'],
    'flashforge-creator5':['httpPort'],
    'snapmaker-u1':['httpPort'],
    'bambu-lab':['mqttPort','ftpsPort']
  }[settings.adapterType] || (virtualPrinter?.protocol === 'prusalink' || virtualPrinter?.manufacturer === 'Prusa' ? ['httpPort'] : []);

  return fleet.some((printer) => {
    if (String(printer.adapterType || '') !== String(settings.adapterType || '')) return false;
    if (String(printer.host || '').trim().toLowerCase() !== String(settings.host || '').trim().toLowerCase()) return false;
    if (settings.serialNumber && printer.serialNumber && String(printer.serialNumber) !== String(settings.serialNumber)) return false;
    return portNames.every((name) => settings[name] == null || Number(printer[name]) === Number(settings[name]));
  });
}

function virtualPrinterPortSummary(virtualPrinter) {
  const ports = virtualPrinter?.ports || {};
  return Object.entries(ports)
    .filter(([name, value]) => name.endsWith('Port') && Number.isFinite(Number(value)))
    .map(([name, value]) => `${name.replace(/Port$/, '')}:${value}`)
    .join(' · ');
}

function renderVirtualPrinterResults(printers = []) {
  if (!virtualPrinterResults) return;
  virtualPrinterResults._printers = printers;
  if (!printers.length) {
    virtualPrinterResults.innerHTML = '<div class="discovery-empty">No virtual printers are currently running. Open the Printer simulator to create one.</div>';
    return;
  }
  virtualPrinterResults.innerHTML = printers.map((printer, index) => {
    const alreadyAdded = virtualPrinterAlreadyAdded(printer);
    const settings = printer.controllerSettings || {};
    const model = [printer.manufacturer, printer.model].filter(Boolean).join(' ');
    const ports = virtualPrinterPortSummary(printer);
    return `<div class="discovery-result ${alreadyAdded ? 'already-added' : ''}">
      <div class="discovery-main">
        <strong>${escapeHtml(printer.name || settings.name || printer.model || 'Virtual printer')}</strong>
        <div class="subtle">${escapeHtml([model, settings.host || printer.host, ports].filter(Boolean).join(' · '))}</div>
        <div class="serial-line">Integrated simulator · ${escapeHtml(settings.adapterType || printer.adapterType || 'unknown adapter')}${settings.serialNumber ? ` · ${escapeHtml(settings.serialNumber)}` : ''}</div>
      </div>
      <button type="button" class="secondary" data-add-virtual-printer="${index}" ${alreadyAdded || !settings.adapterType ? 'disabled' : ''}>${alreadyAdded ? 'Added' : 'Add'}</button>
    </div>`;
  }).join('');
}

async function loadVirtualPrinters() {
  if (!virtualPrinterStatus || !virtualPrinterResults) return;
  if (refreshVirtualPrintersBtn) {
    refreshVirtualPrintersBtn.disabled = true;
    refreshVirtualPrintersBtn.textContent = 'Refreshing…';
  }
  virtualPrinterStatus.textContent = 'Checking integrated simulator…';
  try {
    const status = await api('/api/emulator/status');
    if (!status.enabled || !status.running) {
      virtualPrinterStatus.textContent = 'Printer simulator is disabled. Open the simulator to enable it and create virtual printers.';
      renderVirtualPrinterResults([]);
      return;
    }
    const { printers = [] } = await api('/api/emulator/printers');
    renderVirtualPrinterResults(printers);
    virtualPrinterStatus.textContent = `${printers.length} virtual printer${printers.length === 1 ? '' : 's'} running · click Add to register one with the controller.`;
  } catch (error) {
    virtualPrinterStatus.textContent = `Could not read virtual printers: ${error.message}`;
    renderVirtualPrinterResults([]);
  } finally {
    if (refreshVirtualPrintersBtn) {
      refreshVirtualPrintersBtn.disabled = false;
      refreshVirtualPrintersBtn.textContent = 'Refresh';
    }
  }
}

async function addVirtualPrinter(index, button) {
  const printer = virtualPrinterResults?._printers?.[Number(index)];
  const settings = printer?.controllerSettings;
  if (!printer || !settings?.adapterType) return;
  const original = button?.textContent || 'Add';
  if (button) {
    button.disabled = true;
    button.textContent = 'Adding…';
  }
  formError.classList.add('hidden');
  try {
    await api('/api/printers', { method:'POST', body:JSON.stringify(settings) });
    await loadInitialFleet();
    await loadVirtualPrinters();
    if (virtualPrinterStatus) virtualPrinterStatus.textContent = `${printer.name || printer.model || 'Virtual printer'} added to the controller.`;
  } catch (error) {
    formError.textContent = error.message;
    formError.classList.remove('hidden');
    if (button) {
      button.disabled = false;
      button.textContent = original;
    }
  }
}

function renderDiscoveryResults(printers) {
  if (!printers.length) {
    discoveryResults.innerHTML = '<div class="discovery-empty">No supported printers responded. Manual entry still works.</div>';
    return;
  }
  discoveryResults.innerHTML = printers.map((printer, index) => {
    const supported = Boolean(printer.adapterType);
    const lan = printer.lanMode === true ? 'LAN mode on' : printer.lanMode === false ? 'LAN mode off' : '';
    return `<div class="discovery-result ${printer.alreadyAdded ? 'already-added' : ''}">
      <div class="discovery-main">
        <strong>${escapeHtml(printer.name)}</strong>
        <div class="subtle">${escapeHtml(printer.host)} · ${escapeHtml(printer.manufacturer || '')} ${escapeHtml(printer.model || '')}${lan ? ` · ${escapeHtml(lan)}` : ''}</div>
        <div class="serial-line">${escapeHtml(printer.adapterType || 'unsupported')}${printer.serialNumber ? ` · ${escapeHtml(printer.serialNumber)}` : ''}</div>
      </div>
      <button type="button" class="secondary" data-use-discovery="${index}" ${printer.alreadyAdded || !supported ? 'disabled' : ''}>${printer.alreadyAdded ? 'Added' : supported ? 'Use' : 'Unsupported'}</button>
    </div>`;
  }).join('');
  discoveryResults._printers = printers;
}

async function scanNetwork() {
  scanNetworkBtn.disabled = true;
  scanNetworkBtn.textContent = 'Scanning…';
  discoveryStatus.textContent = 'Scanning for supported local printers…';
  discoveryResults.innerHTML = '';
  try {
    const { printers } = await api('/api/discovery');
    lastDiscoveryAt = Date.now();
    discoveryStatus.textContent = `Found ${printers.length} supported printer${printers.length === 1 ? '' : 's'}.`;
    renderDiscoveryResults(printers);
  } catch (error) {
    discoveryStatus.textContent = `Discovery failed: ${error.message}`;
  } finally {
    scanNetworkBtn.disabled = false;
    scanNetworkBtn.textContent = 'Scan LAN';
  }
}

function openAdd() {
  formError.classList.add('hidden');
  formError.textContent = '';
  addDialog.showModal();
  renderAdapterFields(adapterTypeSelect.value);
  loadVirtualPrinters().catch((error) => console.error('Could not load virtual printers', error));
  if (Date.now() - lastDiscoveryAt > 30000) scanNetwork();
}

document.querySelector('#addPrinterBtn').addEventListener('click', openAdd);
diagnosticsBtn?.addEventListener('click', async () => {
  diagnosticsDialog?.showModal();
  await loadDiagnostics();
});
printerGroupsBtn?.addEventListener('click', async () => {
  printerGroupsDialog?.showModal();
  // Reset immediately on navigation, never after an async load. A slow group
  // refresh must not erase a draft the user has already started typing.
  resetPrinterGroupForm();
  showLegacyPrinterGroupsTab('create');
  if (printerGroupsStatus && !window.__PFC_PREACT_PRINTER_GROUPS__) {
    printerGroupsStatus.textContent = 'Loading printer groups…';
  }
  try {
    await loadPrinterGroups();
    if (printerGroupsStatus && !window.__PFC_PREACT_PRINTER_GROUPS__) {
      printerGroupsStatus.textContent = '';
    }
  } catch (error) {
    if (window.__PFC_PREACT_PRINTER_GROUPS__) {
      window.dispatchEvent(new CustomEvent('pfc:printer-groups-load-error', { detail:{message:error.message} }));
    } else {
      if (printerGroupsStatus) printerGroupsStatus.textContent = '';
      if (printerGroupError) {
        printerGroupError.textContent = error.message;
        printerGroupError.classList.remove('hidden');
      }
    }
  }
});
document.querySelectorAll('[data-printer-groups-close]').forEach((el) => el.addEventListener('click', () => printerGroupsDialog?.close()));
printerGroupCancelEdit?.addEventListener('click', () => {
  resetPrinterGroupForm();
  showLegacyPrinterGroupsTab('groups');
});
printerGroupForm?.addEventListener('submit', async (event) => {
  if (window.__PFC_PREACT_PRINTER_GROUPS__) return;
  event.preventDefault();
  const id = printerGroupId?.value || '';
  const submit = printerGroupSubmit;
  if (submit) submit.disabled = true;
  if (printerGroupError) {
    printerGroupError.textContent = '';
    printerGroupError.classList.add('hidden');
  }
  const printerIds = [...(printerGroupMembers?.querySelectorAll('[data-printer-group-member]:checked') || [])].map((input) => input.value);
  try {
    await api(id ? `/api/printer-groups/${encodeURIComponent(id)}` : '/api/printer-groups', {
      method:id ? 'PATCH' : 'POST',
      body:JSON.stringify({ name:printerGroupName?.value || '', printerIds })
    });
    await loadPrinterGroups();
    resetPrinterGroupForm();
    showLegacyPrinterGroupsTab('groups');
    if (printerGroupsStatus) printerGroupsStatus.textContent = id ? 'Printer group updated.' : 'Printer group created.';
  } catch (error) {
    if (printerGroupError) {
      printerGroupError.textContent = error.message;
      printerGroupError.classList.remove('hidden');
    }
  } finally {
    if (submit) submit.disabled = false;
  }
});
printerGroupsList?.addEventListener('click', async (event) => {
  if (window.__PFC_PREACT_PRINTER_GROUPS__) return;
  const edit = event.target.closest('[data-printer-group-edit]');
  if (edit) {
    const group = (printerGroupsState.groups || []).find((item) => item.id === edit.dataset.printerGroupEdit);
    if (!group) return;
    if (printerGroupId) printerGroupId.value = group.id;
    if (printerGroupName) printerGroupName.value = group.name;
    if (printerGroupFormTitle) printerGroupFormTitle.textContent = 'Edit printer group';
    if (printerGroupSubmit) printerGroupSubmit.textContent = 'Save group';
    printerGroupCancelEdit?.classList.remove('hidden');
    renderPrinterGroupMembers(group.printerIds || []);
    showLegacyPrinterGroupsTab('groups');
    printerGroupName?.focus();
    printerGroupForm?.scrollIntoView({ behavior:'smooth', block:'start' });
    return;
  }
  const remove = event.target.closest('[data-printer-group-delete]');
  if (!remove) return;
  const group = (printerGroupsState.groups || []).find((item) => item.id === remove.dataset.printerGroupDelete);
  if (!group) return;
  if (!confirm(`Delete printer group “${group.name}”?\n\nThe printers themselves will not be removed. Active queue work or maintenance rules that still reference this group must be removed first.`)) return;
  remove.disabled = true;
  try {
    await api(`/api/printer-groups/${encodeURIComponent(group.id)}`, { method:'DELETE' });
    await loadPrinterGroups();
    resetPrinterGroupForm();
    showLegacyPrinterGroupsTab('groups');
    if (printerGroupsStatus) printerGroupsStatus.textContent = `Deleted “${group.name}”.`;
  } catch (error) {
    remove.disabled = false;
    if (printerGroupError) {
      printerGroupError.textContent = error.message;
      printerGroupError.classList.remove('hidden');
    }
  }
});

backupRecoveryBtn?.addEventListener('click', async () => {
  if (backupActionStatus) backupActionStatus.textContent = '';
  clearRestoreInspection();
  if (restoreBackupFileInput) {
    restoreBackupFileInput.value = '';
    restoreBackupFileInput.disabled = false;
  }
  if (restoreInspectBtn) restoreInspectBtn.disabled = false;
  if (restoreCancelStageBtn) restoreCancelStageBtn.classList.add('hidden');
  backupRecoveryDialog?.showModal();
  await Promise.all([loadBackupStatus(), loadRestoreStatus(), loadGoogleDriveStatus(), loadOneDriveStatus(), loadS3Status(), loadCloudRestoreProviders()]);
});
document.querySelectorAll('[data-backup-close]').forEach((el) => el.addEventListener('click', () => {
  clearGoogleDriveAuthPoll();
  clearOneDriveAuthPoll();
  backupRecoveryDialog?.close();
}));
backupCreateBtn?.addEventListener('click', createManualBackup);
googleDriveSaveConfigBtn?.addEventListener('click', saveGoogleDriveConfiguration);
googleDriveUseDefaultConfigBtn?.addEventListener('click', useDefaultGoogleDriveConfiguration);
googleDriveConnectBtn?.addEventListener('click', startGoogleDriveConnection);
googleDriveCheckAuthBtn?.addEventListener('click', pollGoogleDriveAuthorization);
googleDriveTestBtn?.addEventListener('click', testGoogleDriveConnection);
googleDriveDisconnectBtn?.addEventListener('click', disconnectGoogleDrive);
googleDriveBackupBtn?.addEventListener('click', createGoogleDriveBackup);
oneDriveSaveConfigBtn?.addEventListener('click', saveOneDriveConfiguration);
oneDriveUseDefaultConfigBtn?.addEventListener('click', useDefaultOneDriveConfiguration);
oneDriveConnectBtn?.addEventListener('click', startOneDriveConnection);
oneDriveCheckAuthBtn?.addEventListener('click', pollOneDriveAuthorization);
oneDriveTestBtn?.addEventListener('click', testOneDriveConnection);
oneDriveDisconnectBtn?.addEventListener('click', disconnectOneDrive);
oneDriveBackupBtn?.addEventListener('click', createOneDriveBackup);
s3SaveConfigBtn?.addEventListener('click', saveS3Configuration);
s3TestBtn?.addEventListener('click', testS3Connection);
s3ClearConfigBtn?.addEventListener('click', clearS3Configuration);
s3BackupBtn?.addEventListener('click', createS3Backup);
restoreSourceSelect?.addEventListener('change', () => updateRestoreSourceUi());
restoreCloudBackupSelect?.addEventListener('change', clearRestoreInspection);
restoreCloudRefreshBtn?.addEventListener('click', async () => {
  clearRestoreInspection();
  await loadCloudRestoreBackups();
});
backupScheduleFrequency?.addEventListener('change', updateBackupWeekdayVisibility);
backupScheduleDestinationType?.addEventListener('change', updateBackupDestinationVisibility);
backupTestDestinationBtn?.addEventListener('click', testScheduledBackupDestination);
backupSaveScheduleBtn?.addEventListener('click', saveScheduledBackupSettings);
restoreInspectBtn?.addEventListener('click', inspectRestoreFile);
restoreStageBtn?.addEventListener('click', stageRestoreFile);
restoreCancelStageBtn?.addEventListener('click', cancelStagedRestoreUi);
restoreBackupFileInput?.addEventListener('change', clearRestoreInspection);
document.querySelectorAll('[data-diagnostics-close]').forEach((el) => el.addEventListener('click', () => diagnosticsDialog?.close()));
diagnosticsRefreshBtn?.addEventListener('click', loadDiagnostics);
diagnosticsBundleBtn?.addEventListener('click', downloadDiagnosticBundle);
diagnosticsLevel?.addEventListener('change', loadDiagnostics);
diagnosticsSearch?.addEventListener('input', () => {
  clearTimeout(diagnosticsSearchTimer);
  diagnosticsSearchTimer = setTimeout(loadDiagnostics, 250);
});
licenseBtn?.addEventListener('click', () => {
  if (licenseInstallStatus) licenseInstallStatus.textContent = '';
  if (licenseInstallError) {
    licenseInstallError.textContent = '';
    licenseInstallError.classList.add('hidden');
  }
  if (licenseFileInput) licenseFileInput.value = '';
  renderLicenseDialog();
  licenseDialog?.showModal();
});
document.querySelectorAll('[data-license-close]').forEach((el) => el.addEventListener('click', () => licenseDialog?.close()));
licenseInstallForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const file = licenseFileInput?.files?.[0];
  const submit = licenseInstallForm.querySelector('button[type="submit"]');
  if (!file) return;
  if (file.size > 256_000) {
    if (licenseInstallError) {
      licenseInstallError.textContent = 'Licence file is too large.';
      licenseInstallError.classList.remove('hidden');
    }
    return;
  }

  if (submit) submit.disabled = true;
  if (licenseInstallError) {
    licenseInstallError.textContent = '';
    licenseInstallError.classList.add('hidden');
  }
  if (licenseInstallStatus) licenseInstallStatus.textContent = 'Verifying licence signature…';

  try {
    const documentText = await file.text();
    const result = await api('/api/license/install', {
      method:'POST',
      body:JSON.stringify({ license:documentText })
    });
    if (result.license) setControllerLicense(result.license);
    await loadInitialFleet();
    renderLicenseDialog();
    if (licenseFileInput) licenseFileInput.value = '';
    if (licenseInstallStatus) {
      licenseInstallStatus.textContent = `${result.installedLicense?.label || 'Licence'} installed and activated.`;
    }
  } catch (error) {
    if (licenseInstallStatus) licenseInstallStatus.textContent = '';
    if (licenseInstallError) {
      licenseInstallError.textContent = error.message;
      licenseInstallError.classList.remove('hidden');
    }
  } finally {
    if (submit) {
      submit.disabled = false;
      submit.textContent = licenseState?.licenseStatus === 'valid' ? 'Replace licence' : 'Install licence';
    }
  }
});
let pendingReportingLibraryFileId = null;
window.addEventListener('pfc:reporting-open-library-file', (event) => {
  const fileId = String(event?.detail?.id || '').trim();
  if (!fileId) return;
  pendingReportingLibraryFileId = fileId;
  libraryBtn?.click();
});
libraryBtn?.addEventListener('click', async () => {
  if (libraryError) { libraryError.textContent = ''; libraryError.classList.add('hidden'); }
  if (libraryStatus) libraryStatus.textContent = 'Loading Print Library…';
  libraryDialog?.showModal();
  try {
    await refreshPrintLibrary();
    if (pendingReportingLibraryFileId) {
      const fileId = pendingReportingLibraryFileId;
      pendingReportingLibraryFileId = null;
      const file = (libraryState.files || []).find((item) => String(item.id) === fileId);
      if (file) {
        librarySelectedFileId = file.id;
        if (librarySearchInput) librarySearchInput.value = '';
        for (const filter of [libraryUploaderFilter,libraryPrinterFilter, libraryMaterialFilter, libraryTagFilter,
          libraryCategoryFilter, libraryCostFilter, libraryReadinessFilter]) if (filter) filter.value = '';
        if (libraryFavouritesFilter) libraryFavouritesFilter.checked = false;
        libraryCurrentPage = 0;
        renderPrintLibrary();
        await openLibrarySelectedEditor(file);
      }
    }
    if (libraryStatus) libraryStatus.textContent = '';
  } catch (error) {
    if (libraryStatus) libraryStatus.textContent = '';
    if (libraryError) { libraryError.textContent = error.message; libraryError.classList.remove('hidden'); }
  }
});
document.querySelectorAll('[data-library-close]').forEach((el) => el.addEventListener('click', () => libraryDialog?.close()));
function resetLibraryPagination() { libraryCurrentPage=0; renderPrintLibrary(); }
librarySearchInput?.addEventListener('input', resetLibraryPagination);
for(const element of [libraryUploaderFilter,libraryPrinterFilter,libraryMaterialFilter,libraryTagFilter,libraryCategoryFilter,
  libraryCostFilter,libraryReadinessFilter,libraryFavouritesFilter]) {
  element?.addEventListener('change',resetLibraryPagination);
}
libraryClearFiltersBtn?.addEventListener('click',()=>{
  if (librarySearchInput) librarySearchInput.value='';
  for(const field of [libraryUploaderFilter,libraryPrinterFilter,libraryMaterialFilter,libraryTagFilter,libraryCategoryFilter,
    libraryCostFilter,libraryReadinessFilter]) if(field) field.value='';
  if(libraryFavouritesFilter) libraryFavouritesFilter.checked=false;
  resetLibraryPagination();
});
libraryEstimateQuantity?.addEventListener('change',()=>{
  if(libraryEstimateQuantity) libraryEstimateQuantity.value=String(libraryBatchQuantity());
  renderPrintLibrary({preserveScroll:true});
});
librarySortSelect?.addEventListener('change',()=>{
  librarySortKey=librarySortSelect.value;
  libraryCurrentPage=0;
  renderPrintLibrary();
});
librarySortDirectionBtn?.addEventListener('click',()=>{
  librarySortDirection=librarySortDirection==='asc' ? 'desc' : 'asc';
  libraryCurrentPage=0;
  renderPrintLibrary();
});
libraryTableHead?.addEventListener('click',(event)=>{
  const button=event.target.closest('[data-library-sort]');
  if(!button) return;
  const key=button.dataset.librarySort;
  if(librarySortKey===key) librarySortDirection=librarySortDirection==='asc' ? 'desc' : 'asc';
  else { librarySortKey=key;librarySortDirection='asc'; }
  libraryCurrentPage=0;
  renderPrintLibrary();
});
libraryUploadBtn?.addEventListener('click', () => {
  libraryAddForm?.reset();
  renderLibrarySundries(libraryAddSundries);
  if (libraryAddStatus) libraryAddStatus.textContent = '';
  if (libraryAddError) { libraryAddError.textContent = ''; libraryAddError.classList.add('hidden'); }
  libraryAddDialog?.showModal();
});
// Reports & finance owns global profit settings. Keep any already-mounted
// Print Library estimates in sync when an operator saves those settings.
window.addEventListener('pfc:library-pricing-updated',()=>{
  void refreshPrintLibrary().catch(error=>{
    if (libraryStatus) libraryStatus.textContent='Pricing saved, but library estimates could not refresh: '+error.message;
  });
});
document.querySelectorAll('[data-library-preview-close]').forEach((el) => el.addEventListener('click', () => libraryPreviewDialog?.close()));
libraryPreviewDialog?.addEventListener('close', () => {
  if (libraryPreviewImage) {
    libraryPreviewImage.removeAttribute('src');
    libraryPreviewImage.alt = '';
  }
});
document.querySelectorAll('[data-library-add-close]').forEach((el) => el.addEventListener('click', () => libraryAddDialog?.close()));
libraryAddForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const file = libraryFileInput?.files?.[0];
  const submit = libraryAddForm.querySelector('button[type="submit"]');
  if (submit) submit.disabled = true;
  if (libraryAddError) { libraryAddError.textContent = ''; libraryAddError.classList.add('hidden'); }
  if (libraryAddStatus) libraryAddStatus.textContent = file ? `Adding ${file.name} to Print Library…` : '';
  try {
    const stored = await uploadLibraryFile(
      file,
      libraryDescriptionInput?.value || '',
      parsePrinterTargetValue(libraryPrinterTargetInput?.value || ''),
      {
        category:libraryAddCategory?.value || '',
        tags:String(libraryAddTags?.value || '').split(',').map(x=>x.trim()).filter(Boolean),
        sundryCosts:collectLibrarySundries(libraryAddSundries),
        lotsPerPrint:Number(libraryAddLotsPerPrint?.value || 1)
      }
    );
    if (libraryStatus) libraryStatus.textContent = stored.duplicate
      ? `${stored.fileName} is already in the Print Library. Existing details were kept.`
      : `${stored.fileName} added to the Print Library.`;
    libraryAddDialog?.close();
  } catch (error) {
    if (libraryAddStatus) libraryAddStatus.textContent = '';
    if (libraryAddError) { libraryAddError.textContent = error.message; libraryAddError.classList.remove('hidden'); }
  } finally {
    if (submit) submit.disabled = false;
  }
});
document.querySelectorAll('[data-library-metadata-close]').forEach((el) => el.addEventListener('click', () => libraryMetadataDialog?.close()));
libraryMetadataDialog?.addEventListener('close', () => { libraryMetadataFile = null; });
libraryMetadataForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!libraryMetadataFile) return;
  const submit = libraryMetadataForm.querySelector('button[type="submit"]');
  if (submit) submit.disabled = true;
  if (libraryMetadataError) { libraryMetadataError.textContent = ''; libraryMetadataError.classList.add('hidden'); }
  try {
    const editedFileName = libraryMetadataFile.fileName;
    await updateLibraryMetadata(libraryMetadataFile.id, {
      description:libraryMetadataDescription?.value || '',
      printerTarget:parsePrinterTargetValue(libraryMetadataPrinterTarget?.value || ''),
      filamentAssignments:collectLibraryFilamentAssignments(),
      category:libraryMetadataCategory?.value || '',
      tags:String(libraryMetadataTags?.value || '').split(',').map(x=>x.trim()).filter(Boolean),
      favourite:libraryMetadataFavourite?.checked===true,
      sundryCosts:collectLibrarySundries(libraryMetadataSundries),
      lotsPerPrint:Number(libraryMetadataLotsPerPrint?.value || 1)
    });
    libraryMetadataDialog?.close();
    if (libraryStatus) libraryStatus.textContent = `${editedFileName} details updated.`;
  } catch (error) {
    if (libraryMetadataError) { libraryMetadataError.textContent = error.message; libraryMetadataError.classList.remove('hidden'); }
  } finally {
    if (submit) submit.disabled = false;
  }
});
async function openLibrarySelectedEditor(file) {
  if (!file) return;
  libraryMetadataFile = file;
  if (libraryMetadataFileName) libraryMetadataFileName.textContent = file.fileName;
  if (libraryMetadataPrinterTarget) libraryMetadataPrinterTarget.value = printerTargetValue(file.printerTarget);
  if (libraryMetadataDescription) libraryMetadataDescription.value = String(file.description || '');
  if (libraryMetadataTags) libraryMetadataTags.value = (file.tags || []).join(', ');
  if (libraryMetadataCategory) libraryMetadataCategory.value=String(file.category || '');
  if (libraryMetadataFavourite) libraryMetadataFavourite.checked = file.favourite===true;
  renderLibrarySundries(libraryMetadataSundries,file.sundryCosts || []);
  if (libraryMetadataCostCurrency) {
    libraryMetadataCostCurrency.textContent=file.costEstimate?.complete && file.costEstimate.currency
      ? file.costEstimate.currency : 'Not available until filament costing is complete';
  }
  if (libraryMetadataLotsPerPrint) libraryMetadataLotsPerPrint.value=String(file.lotsPerPrint || 1);
  if (libraryMetadataError) { libraryMetadataError.textContent = ''; libraryMetadataError.classList.add('hidden'); }
  if (libraryFilamentAssignments) libraryFilamentAssignments.innerHTML = '<div class="subtle">Loading filament catalogue…</div>';
  libraryMetadataDialog?.showModal();
  try {
    await loadLibraryFilamentCatalogue();
    renderLibraryFilamentAssignments(file);
  } catch (error) {
    if (libraryFilamentAssignments) libraryFilamentAssignments.innerHTML = '<div class="subtle">Filament catalogue could not be loaded.</div>';
    if (libraryMetadataError) { libraryMetadataError.textContent = error.message; libraryMetadataError.classList.remove('hidden'); }
  }
}

libraryQueueSelectedBtn?.addEventListener('click', () => {
  if (libraryActionBusy) return;
  const file = selectedLibraryFile();
  if (file) openQueueAddDialog(file);
});

libraryEditSelectedBtn?.addEventListener('click', () => {
  if (libraryActionBusy) return;
  const file = selectedLibraryFile();
  if (file) void openLibrarySelectedEditor(file);
});

libraryFavouriteSelectedBtn?.addEventListener('click',async ()=>{
  const file=selectedLibraryFile();
  if (!file || libraryActionBusy) return;
  libraryActionBusy=true;
  updateLibrarySelectionToolbar();
  try {
    await api(`/api/library/${encodeURIComponent(file.id)}`,{
      method:'PATCH',body:JSON.stringify({favourite:!file.favourite})
    });
    await refreshPrintLibrary();
  } catch(error) { alert(error.message); }
  finally {libraryActionBusy=false;updateLibrarySelectionToolbar();}
});

libraryDeleteSelectedBtn?.addEventListener('click', async () => {
  if (libraryActionBusy || !canPurgeFarmRecords()) return;
  const file = selectedLibraryFile();
  if (!file || libraryDeletionBlocked(file)) return;
  if (!confirm(`Delete ${file.fileName} from the Print Library? The stored controller copy and all linked completed, failed and cancelled print history will be permanently removed, including reporting records. Historical report totals will change.`)) return;
  libraryActionBusy = true;
  updateLibrarySelectionToolbar();
  try {
    await api(`/api/library/${encodeURIComponent(file.id)}`, { method:'DELETE' });
    librarySelectedFileId = null;
    await refreshPrintLibrary();
    if (libraryStatus) libraryStatus.textContent = `${file.fileName} and its linked print history deleted.`;
  } catch (error) {
    alert(error.message);
  } finally {
    libraryActionBusy = false;
    updateLibrarySelectionToolbar();
  }
});

libraryList?.addEventListener('click', (event) => {
  // Category, tag and status badges shortcut to the existing Advanced Filters.
  // This delegated handler works identically for Preact and fallback rows.
  const categoryBadge=event.target.closest('[data-library-filter-category]');
  const tagBadge=event.target.closest('[data-library-filter-tag]');
  const readinessBadge=event.target.closest('[data-library-filter-readiness]');
  if (categoryBadge || tagBadge || readinessBadge) {
    const field=categoryBadge ? libraryCategoryFilter
      : tagBadge ? libraryTagFilter : libraryReadinessFilter;
    const value=categoryBadge ? categoryBadge.dataset.libraryFilterCategory
      : tagBadge ? tagBadge.dataset.libraryFilterTag : readinessBadge.dataset.libraryFilterReadiness;
    if (!field || !value || ![...field.options].some((option)=>option.value===value)) return;
    field.value=value;
    document.querySelector('#libraryAdvancedFilters')?.setAttribute('open','');
    resetLibraryPagination();
    field.focus({preventScroll:true});
    return;
  }
  const pageButton=event.target.closest('[data-library-page]');
  if (pageButton) {
    libraryCurrentPage+=pageButton.dataset.libraryPage==='next'?1:-1;
    renderPrintLibrary();
    libraryList.focus({preventScroll:true});
    return;
  }
  const previewButton = event.target.closest('[data-library-preview]');
  if (previewButton) {
    const file = (libraryState.files || []).find((item) => item.id === previewButton.dataset.libraryPreview);
    if (!file?.previewUrl) return;
    if (libraryPreviewFileName) libraryPreviewFileName.textContent = file.fileName;
    if (libraryPreviewImage) {
      libraryPreviewImage.src = file.previewUrl;
      libraryPreviewImage.alt = `Preview of ${file.fileName}`;
    }
    libraryPreviewDialog?.showModal();
    return;
  }
  const selectButton = event.target.closest('[data-library-select]');
  if (selectButton) {
    selectLibraryFile(selectButton.dataset.librarySelect, { focus:event.detail === 0 });
    return;
  }
  // Clicking a row selects it. Non-selection interactive controls remain independent.
  if (event.target.closest('button, a, input, select, textarea')) return;
  const row = event.target.closest('[data-library-file]');
  if (row) selectLibraryFile(row.dataset.libraryFile);
});

queueBtn?.addEventListener('click', () => { renderPrintQueue(); queueDialog.showModal(); });
document.querySelectorAll('[data-queue-close]').forEach((el) => el.addEventListener('click', () => queueDialog.close()));
queueAddFileBtn?.addEventListener('click', () => openQueueAddDialog());
document.querySelectorAll('[data-queue-add-close]').forEach((el) => el.addEventListener('click', () => queueAddDialog?.close()));
queueAddDialog?.addEventListener('close', () => {
  queueAddLibraryFile = null;
  queueAddFileField?.classList.remove('hidden');
  queueAddPrinterTargetField?.classList.remove('hidden');
  queueAddPrinterTargetHelp?.classList.remove('hidden');
  queueAddDescriptionField?.classList.remove('hidden');
  if (queueAddFileInput) queueAddFileInput.required = true;
  queueAddSelectedFile?.classList.add('hidden');
});
queueAddForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const file = queueAddFileInput?.files?.[0];
  const submit = queueAddForm.querySelector('button[type="submit"]');
  if (submit) submit.disabled = true;
  if (queueAddError) { queueAddError.textContent = ''; queueAddError.classList.add('hidden'); }
  if (queueAddStatus) queueAddStatus.textContent = queueAddLibraryFile ? 'Adding library file to queue…' : 'Adding file to Print Library and queue…';
  try {
    const data = new FormData(queueAddForm);
    const quantity = Number(data.get('quantity') || 1);
    const priority = String(data.get('priority') || 'normal');
    const groupId = String(data.get('groupId') || '').trim() || null;
    const options = {
      levelingBeforePrint:data.get('levelingBeforePrint') === 'on',
      flowCalibrationBeforePrint:data.get('flowCalibrationBeforePrint') === 'on'
    };
    if (queueAddLibraryFile) await queueLibraryFile(queueAddLibraryFile.id, options, quantity, priority, groupId);
    else await stageAutomaticQueueFile(
      file,
      options,
      quantity,
      priority,
      data.get('description') || '',
      parsePrinterTargetValue(data.get('printerTarget') || ''),
      groupId
    );
    if (queueAddStatus) queueAddStatus.textContent = quantity > 1 ? `Added ${quantity} copies as a production batch` : 'Added to fleet queue';
    queueAddDialog?.close();
    renderPrintQueue();
  } catch (error) {
    if (queueAddStatus) queueAddStatus.textContent = '';
    if (queueAddError) { queueAddError.textContent = error.message; queueAddError.classList.remove('hidden'); }
  } finally {
    if (submit) submit.disabled = false;
  }
});
clearQueueHistoryBtn?.addEventListener('click', async () => {
  if (!canPurgeFarmRecords()) return;
  if (!confirm('Clear completed, failed and cancelled print history? Active and queued jobs will be kept.')) return;
  try {
    const result = await api('/api/queue/history', { method:'DELETE' });
    queueState = result.queue || queueState;
    renderPrintQueue();
    await refreshPrintLibrary().catch(() => {});
  } catch (error) { alert(error.message); }
});
queueActiveList?.addEventListener('change', async (event) => {
  const jobPriority = event.target.closest('[data-queue-priority]');
  const productionPriority = event.target.closest('[data-production-priority-select]');
  if (!jobPriority && !productionPriority) return;
  const previous = jobPriority
    ? (queueState.jobs || []).find((job) => job.id === jobPriority.dataset.queuePriority)?.priority
    : (queueState.productionBatches || []).find((batch) => batch.id === productionPriority.dataset.productionPrioritySelect)?.priority;
  event.target.disabled = true;
  try {
    const endpoint = jobPriority
      ? `/api/queue/${encodeURIComponent(jobPriority.dataset.queuePriority)}/priority`
      : `/api/queue/production/${encodeURIComponent(productionPriority.dataset.productionPrioritySelect)}/priority`;
    const result = await api(endpoint, { method:'POST', body:JSON.stringify({ priority:event.target.value }) });
    queueState = result.queue || queueState;
    renderPrintQueue();
  } catch (error) {
    alert(error.message);
    event.target.value = previous || 'normal';
    event.target.disabled = false;
  }
});

function beginQueuePointerInteraction(event) {
  if (!event.target.closest('button,select,input')) return;
  queuePointerInteractionActive = true;
  if (queueInteractionReleaseTimer) {
    clearTimeout(queueInteractionReleaseTimer);
    queueInteractionReleaseTimer = null;
  }
}

function releaseQueuePointerInteraction() {
  if (queueInteractionReleaseTimer) clearTimeout(queueInteractionReleaseTimer);
  queueInteractionReleaseTimer = setTimeout(() => {
    queueInteractionReleaseTimer = null;
    queuePointerInteractionActive = false;
    if (queueRenderPending) renderPrintQueue();
  }, 0);
}

queueActiveList?.addEventListener('pointerdown', beginQueuePointerInteraction, true);
document.addEventListener('pointerup', releaseQueuePointerInteraction, true);
document.addEventListener('pointercancel', releaseQueuePointerInteraction, true);

queueActiveList?.addEventListener('click', async (event) => {
  const productionAction = event.target.closest('[data-production-action]');
  if (productionAction) {
    const batchId = productionAction.dataset.productionBatch;
    const action = productionAction.dataset.productionAction;
    if (action === 'cancel' && !confirm('Cancel all copies in this production batch that have not started yet? Active prints will continue.')) return;
    productionAction.disabled = true;
    try {
      const result = await api(`/api/queue/production/${encodeURIComponent(batchId)}/${action}`, { method:'POST', body:'{}' });
      queueState = result.queue || queueState;
      renderPrintQueue();
    } catch (error) { alert(error.message); productionAction.disabled = false; }
    return;
  }
  const productionQuantity = event.target.closest('[data-production-quantity]');
  if (productionQuantity) {
    const batchId = productionQuantity.dataset.productionQuantity;
    const card = productionQuantity.closest('[data-production-card]');
    const input = card?.querySelector(`[data-production-quantity-input="${batchId}"]`);
    const quantity = Number(input?.value);
    productionQuantity.disabled = true;
    try {
      const result = await api(`/api/queue/production/${encodeURIComponent(batchId)}/quantity`, { method:'POST', body:JSON.stringify({ quantity }) });
      queueState = result.queue || queueState;
      renderPrintQueue();
    } catch (error) { alert(error.message); productionQuantity.disabled = false; }
    return;
  }
  const cleared = event.target.closest('[data-bed-cleared]');
  if (cleared) {
    const item = (queueState.bedClearance || []).find((entry) => entry.printerId === cleared.dataset.bedCleared);
    if (!item || pendingBedClearanceActions.has(item.printerId)) return;
    pendingBedClearanceActions.add(item.printerId);
    cleared.disabled = true;
    cleared.textContent = 'Continuing…';
    try {
      const confirmed = await confirmBedCleared(item.printerId, item.printerName);
      if (!confirmed) {
        pendingBedClearanceActions.delete(item.printerId);
        cleared.disabled = false;
        cleared.textContent = 'Bed cleared · continue';
      } else {
        pendingBedClearanceActions.delete(item.printerId);
      }
    } catch (error) {
      pendingBedClearanceActions.delete(item.printerId);
      alert(error.message);
      cleared.disabled = false;
      cleared.textContent = 'Bed cleared · continue';
    }
    return;
  }
  const recheck = event.target.closest('[data-queue-recheck]');
  if (recheck) {
    const job = (queueState.jobs || []).find((item) => item.id === recheck.dataset.queueRecheck);
    if (!job) return;
    recheck.disabled = true;
    recheck.textContent = 'Checking…';
    try {
      const result = await api(`/api/queue/${encodeURIComponent(job.id)}/recheck`, { method:'POST', body:'{}' });
      queueState = result.queue || queueState;
      renderPrintQueue();
    } catch (error) { alert(error.message); recheck.disabled = false; recheck.textContent = 'Recheck'; }
    return;
  }
  const cancel = event.target.closest('[data-queue-cancel]');
  if (cancel) {
    const job = (queueState.jobs || []).find((item) => item.id === cancel.dataset.queueCancel);
    if (!job) return;
    const active = job.status === 'starting' || job.status === 'printing';
    if (!confirm(active ? `Cancel ${job.fileName} on ${job.printerName}? This will also cancel the active printer job.` : `Remove ${job.fileName} from the queue?`)) return;
    cancel.disabled = true;
    try {
      const result = await api(`/api/queue/${encodeURIComponent(job.id)}`, { method:'DELETE' });
      queueState = result.queue || queueState;
      renderPrintQueue();
    } catch (error) { alert(error.message); cancel.disabled = false; }
    return;
  }
  const move = event.target.closest('[data-queue-up],[data-queue-down]');
  if (!move) return;
  const id = move.dataset.queueUp || move.dataset.queueDown;
  const direction = move.dataset.queueUp ? -1 : 1;
  const queued = (queueState.jobs || []).filter((job) => job.status === 'queued');
  const index = queued.findIndex((job) => job.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= queued.length) return;
  [queued[index], queued[target]] = [queued[target], queued[index]];
  move.disabled = true;
  try {
    queueState = await api('/api/queue/order', { method:'PUT', body:JSON.stringify({ jobIds:queued.map((job) => job.id) }) });
    renderPrintQueue();
  } catch (error) { alert(error.message); move.disabled = false; }
});
queueHistoryList?.addEventListener('click', async (event) => {
  const productionReprint = event.target.closest('[data-production-reprint]');
  if (productionReprint) {
    const batchId = productionReprint.dataset.productionReprint;
    const batch = (queueState.productionBatches || []).find((item) => item.id === batchId);
    if (!batch) return;
    if (!confirm(`Reprint all ${batch.quantity} copies of ${batch.fileName} as a new production batch?`)) return;
    productionReprint.disabled = true;
    try {
      const result = await api(`/api/queue/production/${encodeURIComponent(batchId)}/reprint`, { method:'POST', body:'{}' });
      queueState = result.queue || queueState;
      renderPrintQueue();
    } catch (error) { alert(error.message); productionReprint.disabled = false; }
    return;
  }
  const button = event.target.closest('[data-queue-reprint]');
  if (!button) return;
  const job = (queueState.jobs || []).find((item) => item.id === button.dataset.queueReprint);
  if (!job) return;
  const printer = fleet.find((item) => item.id === job.printerId);
  button.disabled = true;
  try {
    if (job.assignmentMode === 'automatic') {
      if (!confirm(`Queue ${job.fileName} again for the next available compatible printer?`)) return;
      const result = await api(`/api/queue/${encodeURIComponent(job.id)}/reprint`, { method:'POST', body:'{}' });
      queueState = result.queue || queueState;
      renderPrintQueue();
      return;
    }
    // Re-open Print setup for printers whose physical tool/material state may
    // have changed since the historical job was queued. Never silently reuse
    // a stale mapping.
    if (printer?.capabilities?.printToolMapping || printer?.capabilities?.materialSlotMapping) {
      queueDialog.close();
      await openPrinter(printer.id);
      const setup = await api(`/api/printers/${encodeURIComponent(printer.id)}/print-setup?fileName=${encodeURIComponent(job.fileName)}`);
      if (printer.capabilities?.materialSlotMapping) renderBambuPrintSetup(printer, setup, job.fileName, 'queue');
      else if (printer.adapterType === 'flashforge-creator5') renderCreator5PrintSetup(printer, setup, job.fileName, 'queue');
      else renderU1PrintSetup(printer, setup, job.fileName, 'queue');
      return;
    }
    if (!confirm(`Queue ${job.fileName} again on ${job.printerName}?`)) return;
    const result = await api(`/api/queue/${encodeURIComponent(job.id)}/reprint`, { method:'POST', body:'{}' });
    queueState = result.queue || queueState;
    renderPrintQueue();
  } catch (error) { alert(error.message); button.disabled = false; }
});
if (!window.__PFC_PREACT_DASHBOARD__) {
  farmOperationsToggle?.addEventListener('click', () => {
    if (activeRoute !== '/' || batchBusy) return;
    setSelectionMode(!selectionMode);
  });
}
document.querySelectorAll('[data-add-printer]').forEach((el) => el.addEventListener('click', openAdd));
document.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', () => el.closest('dialog').close()));
scanNetworkBtn.addEventListener('click', scanNetwork);
refreshVirtualPrintersBtn?.addEventListener('click', () => loadVirtualPrinters());
openSimulatorBtn?.addEventListener('click', () => {
  addDialog.close();
  navigateController('/simulator');
  topbarContextTitle?.focus({ preventScroll:true });
});
virtualPrinterResults?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-add-virtual-printer]');
  if (!button) return;
  addVirtualPrinter(button.dataset.addVirtualPrinter, button);
});
adapterTypeSelect.addEventListener('change', () => renderAdapterFields(adapterTypeSelect.value));

discoveryResults.addEventListener('click', (event) => {
  const button = event.target.closest('[data-use-discovery]');
  if (!button) return;
  const printer = discoveryResults._printers?.[Number(button.dataset.useDiscovery)];
  if (!printer) return;
  const type = printer.adapterType || 'flashforge-ad5m';
  adapterTypeSelect.value = type;
  renderAdapterFields(type, {
    serialNumber: printer.serialNumber || '',
    model: printer.model || '',
    httpPort: printer.httpPort || (type === 'snapmaker-u1' ? 7125 : 8898),
    mqttPort: printer.mqttPort || 8883,
    ftpsPort: printer.ftpsPort || 990,
    cameraPort: printer.cameraPort || (type === 'bambu-lab' ? 6000 : 8080)
  });
  addForm.elements.name.value = printer.name || printer.model || 'Printer';
  addForm.elements.host.value = printer.host || '';
  const firstSpecific = adapterFields.querySelector('input:not([type=hidden])');
  firstSpecific?.focus();
});

addForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submit = addForm.querySelector('[type=submit]');
  submit.disabled = true;
  submit.textContent = 'Testing…';
  formError.classList.add('hidden');
  try {
    const body = Object.fromEntries(new FormData(addForm));
    await api('/api/printers', { method:'POST', body: JSON.stringify(body) });
    addForm.reset();
    if (adapters.length) adapterTypeSelect.value = adapters[0].type;
    renderAdapterFields(adapterTypeSelect.value);
    addDialog.close();
    lastDiscoveryAt = 0;
  } catch (error) {
    formError.textContent = error.message;
    formError.classList.remove('hidden');
  } finally {
    submit.disabled = false;
    submit.textContent = 'Test & add';
  }
});

if (!window.__PFC_PREACT_DASHBOARD__) {
  summaryEl.addEventListener('click', (event) => {
    const filter = event.target.closest('[data-dashboard-filter]');
    if (!filter) return;
    setDashboardFilter(filter.dataset.dashboardFilter);
  });

  dashboardGroupFilter?.addEventListener('change', () => {
    setDashboardGroupFilter(dashboardGroupFilter.value);
  });
}

window.addEventListener('pfc:dashboard-action', (event) => {
  const action = event?.detail || {};
  if (action.type === 'filter') {
    setDashboardFilter(action.value);
    return;
  }
  if (action.type === 'group') {
    setDashboardGroupFilter(action.value);
    return;
  }
  if (action.type === 'view') {
    applyDashboardViewMode(action.value, { persist:true });
    return;
  }
  if (action.type === 'operations' && activeRoute === '/' && !batchBusy) {
    setSelectionMode(Boolean(action.value));
  }
});

alertsBtn?.addEventListener('click', () => {
  navigateController('/alerts');
});

maintenanceAlertBtn?.addEventListener('click', () => {
  setDashboardFilter(dashboardFilter === 'maintenance' ? 'all' : 'maintenance');
});

fleetFilterEmptyEl?.addEventListener('click', (event) => {
  if (!event.target.closest('[data-dashboard-filter-reset]')) return;
  resetDashboardFilters();
});

fleetEl.addEventListener('click', (event) => {
  const maintenanceShortcut = event.target.closest('[data-maintenance-open-printer]');
  if (maintenanceShortcut) {
    navigateController('/maintenance');
    window.dispatchEvent(new CustomEvent('pfc:open-maintenance', {
      detail:{ printerId:maintenanceShortcut.dataset.maintenanceOpenPrinter }
    }));
    return;
  }

  const licenceToggle = event.target.closest('[data-license-slot-toggle]');
  if (licenceToggle) {
    const card = licenceToggle.closest('[data-printer-card]');
    const printer = card ? fleet.find((item) => item.id === card.dataset.printerCard) : null;
    if (!printer) return;
    const active = licenceToggle.dataset.licenseSlotToggle === 'on';
    licenceToggle.disabled = true;
    api(`/api/printers/${encodeURIComponent(printer.id)}/license-slot`, {
      method:'PUT',
      body:JSON.stringify({ active })
    }).then((result) => {
      if (result.license) setControllerLicense(result.license);
      return loadInitialFleet();
    }).catch((error) => {
      alert(error.message);
      licenceToggle.disabled = false;
    });
    return;
  }

  const bedCleared = event.target.closest('[data-bed-cleared-card]');
  if (bedCleared) {
    const card = bedCleared.closest('[data-printer-card]');
    if (!card) return;
    const printer = fleet.find((item) => item.id === card.dataset.printerCard);
    bedCleared.disabled = true;
    confirmBedCleared(card.dataset.printerCard, printer?.name)
      .then((confirmed) => { if (!confirmed) bedCleared.disabled = false; })
      .catch((error) => { alert(error.message); bedCleared.disabled = false; });
    return;
  }
  const stopPreheat = event.target.closest('[data-stop-preheat]');
  if (stopPreheat) {
    const card = stopPreheat.closest('[data-printer-card]');
    if (!card) return;
    stopPreheat.disabled = true;
    api(`/api/printers/${encodeURIComponent(card.dataset.printerCard)}/chamber-preheat`, { method:'DELETE' })
      .then((result) => {
        if (result.warning) alert(result.warning);
        const printer = fleet.find((item) => item.id === card.dataset.printerCard);
        showUiToast('Chamber preheat stop requested.', { title:printer?.name || 'Printer', tone:'success' });
      })
      .catch((error) => {
        showUiToast(error.message, { title:'Could not stop preheat', tone:'error' });
        alert(error.message);
        stopPreheat.disabled = false;
      });
    return;
  }
  const earlier = event.target.closest('[data-move-earlier]');
  if (earlier) {
    movePrinterCard(earlier.closest('[data-printer-card]'), -1);
    return;
  }
  const later = event.target.closest('[data-move-later]');
  if (later) {
    movePrinterCard(later.closest('[data-printer-card]'), 1);
    return;
  }
  const button = event.target.closest('[data-open]');
  if (button) {
    openPrinter(button.dataset.open).catch((error) => {
      console.error('Could not open printer details', error);
      if (printerDialog.open && currentPrinterId === button.dataset.open) {
        alert(`Could not open ${fleet.find((item) => item.id === button.dataset.open)?.name || 'printer'}: ${error.message}`);
      }
    });
  }
});

fleetEl.addEventListener('change', (event) => {
  const checkbox = event.target.closest?.('[data-printer-select]');
  if (!checkbox) return;
  const card = checkbox.closest('[data-printer-card]');
  if (!card) return;
  togglePrinterSelection(card.dataset.printerCard, checkbox.checked);
});

fleetEl.addEventListener('click', async (event) => {
  const control = event.target.closest('[data-card-job-control]');
  if (!control || !control.dataset.cardJobControl) return;
  const card = control.closest('[data-printer-card]');
  if (!card) return;
  const action = control.dataset.cardJobControl;
  control.disabled = true;
  try {
    await command(card.dataset.printerCard, 'job', { action });
    const printer = fleet.find((item) => item.id === card.dataset.printerCard);
    showUiToast(
      action === 'resume' ? 'Resume requested for the current print.' : 'Pause requested for the current print.',
      { title:printer?.name || 'Printer', tone:'success' }
    );
  } catch (error) {
    showUiToast(error.message, {
      title:action === 'resume' ? 'Could not resume print' : 'Could not pause print',
      tone:'error'
    });
    showError(error);
  } finally {
    control.disabled = false;
  }
});

fleetEl.addEventListener('pointerdown', (event) => {
  const handle = event.target.closest('[data-drag-handle]');
  if (!handle) return;
  const card = handle.closest('[data-printer-card]');
  if (card) card.draggable = true;
});

const disableCardDragging = (event) => {
  const card = event.target.closest?.('[data-printer-card]');
  if (card && !card.classList.contains('dragging')) card.draggable = false;
};
fleetEl.addEventListener('pointerup', disableCardDragging);
fleetEl.addEventListener('pointercancel', disableCardDragging);

fleetEl.addEventListener('dragstart', (event) => {
  const card = event.target.closest?.('[data-printer-card]');
  if (!card || card.draggable !== true) {
    event.preventDefault();
    return;
  }
  reorderInProgress = true;
  card.classList.add('dragging');
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', card.dataset.printerCard);
});

fleetEl.addEventListener('dragover', (event) => {
  const draggingCard = fleetEl.querySelector('.card.dragging');
  if (!draggingCard) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  const target = cardBeforePointer(fleetEl, event.clientX, event.clientY, draggingCard);
  if (!target) {
    fleetEl.appendChild(draggingCard);
    return;
  }
  if (target.before) fleetEl.insertBefore(draggingCard, target.card);
  else fleetEl.insertBefore(draggingCard, target.card.nextElementSibling);
});

fleetEl.addEventListener('drop', (event) => {
  if (!fleetEl.querySelector('.card.dragging')) return;
  event.preventDefault();
});

fleetEl.addEventListener('dragend', (event) => {
  const card = event.target.closest?.('[data-printer-card]');
  if (!card) return;
  card.classList.remove('dragging');
  card.draggable = false;
  reorderInProgress = false;
  queueDashboardOrderSave();
});

fleetEl.addEventListener('keydown', (event) => {
  const handle = event.target.closest?.('[data-drag-handle]');
  if (!handle || !event.altKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  movePrinterCard(handle.closest('[data-printer-card]'), ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1);
});

async function command(id, action, body = {}) {
  await api(`/api/printers/${id}/${action}`, { method:'POST', body: JSON.stringify(body) });
}

const batchActionDefinitions = {
  'distribute-file': {
    title: 'Upload & distribute file',
    fields: `
      <label>G-code / 3MF file<input name="file" type="file" accept=".gcode,.gx,.3mf" required></label>
      <div class="batch-field-grid distribution-options">
        <label class="checkbox-label"><input name="levelingBeforePrint" type="checkbox" checked> <span>Level supported printers before print</span></label>
        <label class="checkbox-label"><input name="flowCalibrationBeforePrint" type="checkbox"> <span>Flow-calibrate supported printers before print</span></label>
        <label class="checkbox-label"><input name="startPrint" type="checkbox"> <span>Start after verified upload</span></label>
      </div>
      <div class="field-help">The controller uploads to each selected printer, verifies the file is visible in printer storage, and only then starts printing when requested. Maximum file size 512 MB.</div>`
  },
  fans: {
    title: 'Set fan speeds',
    fields: `
      <div class="batch-field-grid">
        <label>Cooling fan % <span class="field-inline-help">blank = unchanged</span><input name="coolingFan" type="number" min="0" max="100" placeholder="0-100"></label>
        <label>Chamber fan % <span class="field-inline-help">blank = unchanged</span><input name="chamberFan" type="number" min="0" max="100" placeholder="0-100"></label>
      </div>`
  },
  'chamber-preheat-start': {
    title: 'Start chamber preheat',
    fields: `
      <div class="batch-field-grid">
        <label>Bed setpoint °C<input name="bedTemperature" type="number" min="30" max="110" value="90" required></label>
        <label>Duration minutes<input name="durationMinutes" type="number" min="1" max="120" value="45" required></label>
      </div>
      <div class="field-help">Only idle printers will start preheating. Busy, offline, faulted, or hardware-incompatible printers will be skipped. Each printer's own bed-temperature limit applies.</div>`
  }
};

function selectedNamesSummary() {
  const printers = selectedPrinters();
  if (!printers.length) return 'No printers selected';
  if (printers.length <= 3) return printers.map((printer) => printer.name).join(', ');
  return `${printers.slice(0, 3).map((printer) => printer.name).join(', ')} + ${printers.length - 3} more`;
}

function openBatchAction(action) {
  if (!selectedPrinterIds.size) return;
  const definition = batchActionDefinitions[action];
  if (!definition) return;
  pendingBatchAction = action;
  batchActionTitle.textContent = definition.title;
  batchActionSubtitle.textContent = `${selectedPrinterIds.size} selected · ${selectedNamesSummary()}`;
  batchActionFields.innerHTML = definition.fields;
  batchActionError.textContent = '';
  batchActionError.classList.add('hidden');
  const submit = batchActionForm.querySelector('[type=submit]');
  if (submit) submit.textContent = action === 'distribute-file' ? 'Upload to selected' : 'Apply';
  batchActionDialog.showModal();
}

function batchPayloadFromForm(action) {
  const form = new FormData(batchActionForm);
  if (action === 'fans') {
    const params = {};
    if (String(form.get('coolingFan') || '').trim() !== '') params.coolingFan = Number(form.get('coolingFan'));
    if (String(form.get('chamberFan') || '').trim() !== '') params.chamberFan = Number(form.get('chamberFan'));
    if (params.coolingFan === undefined && params.chamberFan === undefined) throw new Error('Enter a cooling and/or chamber fan speed');
    return params;
  }
  if (action === 'chamber-preheat-start') {
    return {
      bedTemperature: Number(form.get('bedTemperature')),
      durationMinutes: Number(form.get('durationMinutes'))
    };
  }
  return {};
}

async function runFileDistribution() {
  if (!selectedPrinterIds.size) throw new Error('Select at least one printer');
  const form = new FormData(batchActionForm);
  const file = form.get('file');
  if (!(file instanceof File) || !file.size) throw new Error('Choose a file to upload');
  if (!/\.(?:gcode|gx|3mf)$/i.test(file.name)) throw new Error('Choose a .gcode, .gx, or .3mf file');
  if (file.size > 512 * 1024 * 1024) throw new Error('File exceeds the 512 MB upload limit');

  const startPrint = form.get('startPrint') === 'on';
  const levelingBeforePrint = form.get('levelingBeforePrint') === 'on';
  const flowCalibrationBeforePrint = form.get('flowCalibrationBeforePrint') === 'on';
  if (startPrint && !confirm(`Upload ${file.name} to ${selectedPrinterIds.size} selected printer(s) and start printing after each upload is verified?${selectedMaterialPreflightText()}`)) return null;

  setBatchBusy(true);
  batchResult.textContent = `Uploading ${file.name}…`;
  batchResult.classList.remove('has-errors');
  batchResult.removeAttribute('title');
  try {
    const response = await fetch('/api/distribute', {
      method: 'POST',
      headers: {
        'content-type': 'application/octet-stream',
        'x-file-name': encodeURIComponent(file.name),
        'x-printer-ids': JSON.stringify([...selectedPrinterIds]),
        'x-start-print': String(startPrint),
        'x-level-before-print': String(levelingBeforePrint),
        'x-flow-calibration-before-print': String(flowCalibrationBeforePrint)
      },
      body: file
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Upload failed (${response.status})`);

    const failed = (result.results || []).filter((item) => !item.ok);
    const pieces = [`${result.verified}/${result.requested} verified`];
    if (startPrint) pieces.push(`${result.started} started`);
    if (failed.length) pieces.push(`${failed.length} failed`);
    batchResult.textContent = `${file.name} · ${pieces.join(' · ')}`;
    batchResult.classList.toggle('has-errors', failed.length > 0);
    batchResult.title = (result.results || []).map((item) => {
      if (item.ok) return `${item.name}: uploaded and verified${item.started ? ' · print started' : ''}`;
      return `${item.name}: ${item.error || 'failed'}`;
    }).join('\n');
    return result;
  } finally {
    setBatchBusy(false);
    updateBatchUi();
  }
}

function setBatchBusy(busy) {
  batchBusy = Boolean(busy);
  batchToolbar.querySelectorAll('button').forEach((button) => { button.disabled = batchBusy || (button.matches('[data-batch-open],[data-batch-direct]') && selectedPrinterIds.size === 0); });
  // Also disable the Preact switch while requests are in flight.
  if (!window.__PFC_PREACT_DASHBOARD__ && farmOperationsToggle) farmOperationsToggle.disabled = batchBusy;
  publishDashboardUiState();
}

async function runBatchAction(action, params = {}) {
  if (!selectedPrinterIds.size) throw new Error('Select at least one printer');
  setBatchBusy(true);
  batchResult.textContent = 'Applying…';
  batchResult.removeAttribute('title');
  try {
    const result = await api('/api/batch', {
      method:'POST',
      body: JSON.stringify({ printerIds: [...selectedPrinterIds], action, params })
    });
    const failed = (result.results || []).filter((item) => !item.ok);
    batchResult.textContent = failed.length
      ? `${result.succeeded} succeeded · ${failed.length} skipped/failed`
      : `${result.succeeded} succeeded`;
    batchResult.classList.toggle('has-errors', failed.length > 0);
    if (failed.length) batchResult.title = failed.map((item) => `${item.name}: ${item.error}`).join('\n');
    else batchResult.removeAttribute('title');
    return result;
  } finally {
    setBatchBusy(false);
    updateBatchUi();
  }
}

batchToolbar.addEventListener('click', async (event) => {
  const selectAll = event.target.closest('[data-batch-select-all]');
  if (selectAll) {
    fleet.forEach((printer) => selectedPrinterIds.add(printer.id));
    updateBatchUi();
    return;
  }
  if (event.target.closest('[data-batch-clear]')) {
    selectedPrinterIds.clear();
    batchResult.textContent = '';
    batchResult.classList.remove('has-errors');
    batchResult.removeAttribute('title');
    updateBatchUi();
    return;
  }
  const open = event.target.closest('[data-batch-open]');
  if (open) {
    openBatchAction(open.dataset.batchOpen);
    return;
  }
  const direct = event.target.closest('[data-batch-direct]');
  if (!direct) return;
  const action = direct.dataset.batchDirect;
  const confirmations = {
    'chamber-preheat-stop': `Stop chamber preheat on the ${selectedPrinterIds.size} selected printer(s)?`,
    'heaters-off': `Turn the nozzle and bed heaters OFF on the ${selectedPrinterIds.size} selected printer(s)?`,
    cancel: `Cancel active prints on the ${selectedPrinterIds.size} selected printer(s)? This cannot be undone.`
  };
  if (confirmations[action] && !confirm(confirmations[action])) return;
  try {
    await runBatchAction(action);
  } catch (error) {
    batchResult.textContent = error.message;
    batchResult.classList.add('has-errors');
  }
});

batchActionForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  batchActionError.classList.add('hidden');
  const submit = batchActionForm.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    if (pendingBatchAction === 'distribute-file') {
      const result = await runFileDistribution();
      if (result) batchActionDialog.close();
      return;
    }
    const params = batchPayloadFromForm(pendingBatchAction);
    if (pendingBatchAction === 'chamber-preheat-start' && !confirm(`Start chamber preheat on the ${selectedPrinterIds.size} selected printer(s)?`)) return;
    await runBatchAction(pendingBatchAction, params);
    batchActionDialog.close();
  } catch (error) {
    batchActionError.textContent = error.message;
    batchActionError.classList.remove('hidden');
  } finally {
    submit.disabled = false;
  }
});

document.querySelectorAll('[data-batch-dialog-close]').forEach((button) => button.addEventListener('click', () => batchActionDialog.close()));
batchActionDialog.addEventListener('close', () => {
  pendingBatchAction = null;
  batchActionFields.innerHTML = '';
  const submit = batchActionForm.querySelector('[type=submit]');
  if (submit) submit.textContent = 'Apply';
});

function detailCameraMarkup(printer) {
  if (!printer.capabilities?.camera) return '';
  if (!printer.online) return '<div class="detail-camera camera-placeholder">Camera unavailable while printer is offline</div>';
  if (printer.cameraAvailable === false) return '<div class="detail-camera camera-placeholder">Camera unavailable</div>';
  const cameraUrl = `/api/printers/${encodeURIComponent(printer.id)}/camera/stream`;
  return `<img class="detail-camera" src="${escapeHtml(cameraUrl)}" alt="${escapeHtml(printer.name)} camera">`;
}

function filamentMaterialName(filament = {}) {
  const parts = [filament.material, filament.materialVariant].filter((value, index, all) => value && all.indexOf(value) === index);
  return parts.length ? parts.join(' · ') : 'Material unknown';
}

function filamentMetaText(filament = {}) {
  const source = filament.materialSource === 'manual'
    ? 'Manually assigned'
    : filament.materialSource === 'rfid'
      ? 'RFID detected'
      : filament.materialSource === 'printer'
        ? 'Printer reported'
        : null;
  const reported = filament.materialSource === 'manual' && filament.reportedMaterial
    ? `Printer reports ${filament.reportedMaterial}`
    : null;
  const values = [source, reported, filament.vendor || filament.manufacturer, normalizeColor(filament.color)].filter(Boolean);
  return values.length ? values.join(' · ') : 'No material metadata';
}

function filamentPresenceText(filament = {}) {
  if (filament.present === true) return filament.detecting ? 'Filament detected · reading tag…' : 'Filament detected';
  if (filament.present === false) return 'No filament detected';
  return 'Filament presence unavailable';
}

function materialSummaryText(tools = []) {
  const known = tools.filter((tool) => tool.filament?.present !== null);
  const loaded = known.filter((tool) => tool.filament?.present === true).length;
  const metadata = tools.filter((tool) => tool.filament?.metadataAvailable).length;
  if (!known.length) return `Filament presence unavailable · material data on ${metadata}/${tools.length}`;
  return `${loaded}/${known.length} toolheads report filament · material data on ${metadata}/${tools.length}`;
}

function materialSwatchColor(filament = {}) {
  const exact = /^#[0-9A-Fa-f]{6}$/.test(String(filament.color || '')) ? filament.color : null;
  if (exact) return exact;
  return filamentColorFamilyOption(filament.colorFamily)?.representative || null;
}

function filamentRgbText(value) {
  const color = normalizeColor(value);
  if (!color) return null;
  const red = Number.parseInt(color.slice(1, 3), 16);
  const green = Number.parseInt(color.slice(3, 5), 16);
  const blue = Number.parseInt(color.slice(5, 7), 16);
  return `RGB(${red}, ${green}, ${blue})`;
}

function filamentColorText(value) {
  const color = normalizeColor(value);
  if (!color) return null;
  return `${color} · ${filamentRgbText(color)}`;
}

function filamentColorDisplayText(filament = {}) {
  const exact = filamentColorText(filament.color);
  const familyOption = filamentColorFamilyOption(filament.colorFamily);
  const family = familyOption ? filamentColorFamilyLabel(familyOption) : null;
  if (family && exact) return `${family} · ${exact}`;
  return family || exact;
}

const CONTROLLER_FILAMENT_TYPES = Object.freeze([
  'PLA', 'PETG', 'ABS', 'ASA', 'TPU', 'PVA', 'PA', 'Nylon',
  'PA-CF', 'PA-GF', 'PA6-CF', 'PA6-GF', 'PC', 'PC-ABS',
  'PLA-CF', 'PETG-CF', 'ASA-CF', 'PC-CF', 'HIPS', 'PP', 'PET', 'PEBA'
]);

function filamentTypeSelectMarkup({
  value = '',
  inputAttributes = '',
  disabled = false,
  placeholder = 'Select type'
} = {}) {
  const raw = String(value || '').trim();
  const match = CONTROLLER_FILAMENT_TYPES.find((item) => item.toLowerCase() === raw.toLowerCase()) || '';
  const selectedValue = match || raw;
  const options = selectedValue && !CONTROLLER_FILAMENT_TYPES.includes(selectedValue)
    ? [selectedValue, ...CONTROLLER_FILAMENT_TYPES]
    : [...CONTROLLER_FILAMENT_TYPES];
  return `<select ${inputAttributes}${disabled ? ' disabled' : ''}>
    <option value=""${selectedValue ? '' : ' selected'}>${escapeHtml(placeholder)}</option>
    ${options.map((item) => `<option value="${escapeHtml(item)}"${item === selectedValue ? ' selected' : ''}>${escapeHtml(item)}</option>`).join('')}
  </select>`;
}

function setFilamentTypeSelectValue(select, value) {
  if (!select) return;
  const raw = String(value || '').trim();
  const normalized = CONTROLLER_FILAMENT_TYPES.find((item) => item.toLowerCase() === raw.toLowerCase()) || raw;
  for (const option of [...select.querySelectorAll('option[data-dynamic-filament]')]) option.remove();
  if (normalized && ![...select.options].some((option) => option.value === normalized)) {
    const option = document.createElement('option');
    option.value = normalized;
    option.textContent = normalized;
    option.dataset.dynamicFilament = '1';
    select.append(option);
  }
  select.value = normalized;
}

function multiToolControlHelpText(baseText = '', detailText = '') {
  return [String(baseText || '').trim(), String(detailText || '').trim()].filter(Boolean).join(' ');
}

function multiToolFilamentHelpText(detailText = '') {
  return multiToolControlHelpText('Used by the controller for queue compatibility and dashboard colour.', detailText);
}

function multiToolNozzleHelpText(detailText = '') {
  return multiToolControlHelpText('Used by the controller for queue compatibility.', detailText);
}

function multiToolControlHelpMarkup(text, attributes = '') {
  const value = String(text || '').trim();
  if (!value) return '';
  const attrs = String(attributes || '').trim();
  return `<small class="multi-tool-control-help"${attrs ? ` ${attrs}` : ''}>${escapeHtml(value)}</small>`;
}

function bambuExternalFilamentPalette(source = {}) {
  const colors=FILAMENT_COLOR_FAMILIES.map((item)=>({
    value:item.representative, label:item.label, representative:item.representative
  }));
  const current=normalizeColor(source.color);
  if(current && !colors.some((item)=>item.value===current))
    colors.unshift({value:current,label:`Current (${current})`,representative:current});
  return colors;
}

const BAMBU_EXTERNAL_FILAMENT_TYPES = Object.freeze([
  'PLA','PLA-CF','PETG','PETG-CF','ABS','ASA','TPU','PVA','PA','PA-CF','PC'
]);

function bambuExternalFilamentEditState(printer) {
  if(printer?.adapterType!=='bambu-lab' || !['P1P','P1S','X1C','A1','A1 MINI'].includes(String(printer.model||'').toUpperCase())
    || !printer.capabilities?.filamentTypeControl || !printer.capabilities?.filamentColorControl)
    return {enabled:false,message:'External spool configuration is unavailable.'};
  if(String(printer.status?.status||'').toLowerCase()!=='idle')
    return {enabled:false,message:'External spool filament can be changed only while the printer is idle.'};
  return {enabled:true,message:'Writes the external spool to the printer and verifies its reported type and colour. AMS slots are unchanged.'};
}

function bambuExternalFilamentControlMarkup(printer) {
  const state=bambuExternalFilamentEditState(printer);
  if(printer?.adapterType!=='bambu-lab' || !['P1P','P1S','X1C','A1','A1 MINI'].includes(String(printer.model||'').toUpperCase())
    || !printer.capabilities?.filamentTypeControl || !printer.capabilities?.filamentColorControl) return '';
  if(typeof window!=='undefined' && window.__PFC_PREACT_DETAIL__)
    return '<div class="bambu-external-filament-control" data-preact-toolhead-control="bambu-filament" data-tool-index="0"></div>';
  const source=(printer.status?.materialSources||[]).find((item)=>item.kind==='external')||{};
  const material=String(source.material||'').trim().toUpperCase();
  const family=filamentColorFamilyOption(source.colorFamily);
  return `<div class="bambu-external-filament-control">
    <strong class="bambu-external-title">External spool</strong>
    <div class="toolhead-dropdown-pair">
      <label>Filament type
        <select data-bambu-external-material${state.enabled?'':' disabled'}>
          <option value="">Select type</option>
          ${[...new Set([material,...BAMBU_EXTERNAL_FILAMENT_TYPES].filter(Boolean))].map((type)=>
            `<option value="${escapeHtml(type)}"${type===material?' selected':''}>${escapeHtml(type)}</option>`).join('')}
        </select>
      </label>
      <label>Colour
        ${colorFamilyDropdownMarkup({value:family?.value||'',inputAttributes:'data-bambu-external-colour',disabled:!state.enabled})}
      </label>
    </div>
    <button type="button" class="primary toolhead-action-button" data-bambu-external-save${state.enabled?'':' disabled'}>Set filament</button>
    ${multiToolControlHelpMarkup(state.message)}
  </div>`;
}


function bambuAmsFilamentEditState(printer,source={}) {
  if(printer?.adapterType!=='bambu-lab'
    || !['P1P','P1S','X1C','A1','A1 MINI'].includes(String(printer.model||'').toUpperCase())
    || !printer.capabilities?.filamentTypeControl || !printer.capabilities?.filamentColorControl)
    return {enabled:false,message:'AMS slot editing is unsupported on this printer.'};
  if(source.present!==true)return {enabled:false,message:'Empty AMS slot — insert a spool first.'};
  if(source.rfidState==='rfid')return {enabled:false,message:'Bambu RFID filament — read-only.'};
  if(source.rfidState!=='manual')return {enabled:false,message:'RFID status not reported — read-only for safety.'};
  if(String(printer.status?.status||'').toLowerCase()!=='idle')
    return {enabled:false,message:'Set AMS filament only while the printer is idle.'};
  return {enabled:true,message:['A1','A1 MINI'].includes(String(printer.model||'').toUpperCase())
    ? 'Updates this AMS Lite slot and verifies it on the printer. Only use AMS Lite-compatible filament (standard flexible TPU and PETG-CF are unsuitable).'
    : 'Updates this non-RFID AMS slot on the printer and verifies the result.'};
}

function bambuAmsFilamentControlMarkup(printer,source={}) {
  if(source.kind!=='ams' || printer?.adapterType!=='bambu-lab'
    || !['P1P','P1S','X1C','A1','A1 MINI'].includes(String(printer.model||'').toUpperCase()))return '';
  const state=bambuAmsFilamentEditState(printer,source);
  if(typeof window!=='undefined' && window.__PFC_PREACT_DETAIL__)
    return `<div class="bambu-ams-filament-control" data-preact-toolhead-control="bambu-ams-filament" data-tool-index="${source.protocolIndex}"></div>`;
  const material=String(source.material||'').trim().toUpperCase();
  const family=filamentColorFamilyOption(source.colorFamily);
  return `<div class="bambu-ams-filament-control" data-bambu-ams-control="${source.protocolIndex}" data-ams-unit="${source.unitIndex}" data-ams-slot="${source.slotIndex}">
    <div class="toolhead-dropdown-pair">
      <label>Filament type
        <select data-bambu-ams-material${state.enabled?'':' disabled'}>
          <option value="">Select type</option>
          ${[...new Set([material,...BAMBU_EXTERNAL_FILAMENT_TYPES].filter(Boolean))].map((type)=>
            `<option value="${escapeHtml(type)}"${type===material?' selected':''}>${escapeHtml(type)}</option>`).join('')}
        </select>
      </label>
      <label>Colour
        ${colorFamilyDropdownMarkup({value:family?.value||'',inputAttributes:'data-bambu-ams-colour',disabled:!state.enabled})}
      </label>
    </div>
    <button type="button" class="primary toolhead-action-button" data-bambu-ams-save${state.enabled?'':' disabled'}>Set filament</button>
    ${multiToolControlHelpMarkup(state.message,'data-bambu-ams-help')}
  </div>`;
}

function u1FilamentConfigEditState(printer, tool = {}) {
  const filament = tool.filament || {};
  if (printer?.adapterType !== 'snapmaker-u1' || !printer?.capabilities?.filamentTypeControl || !printer?.capabilities?.filamentColorControl) {
    return { enabled:false, message:'Filament editing is unavailable.' };
  }
  if (String(printer.status?.status || '').toLowerCase() !== 'idle') {
    return { enabled:false, message:'Filament can be changed only while the U1 is idle.' };
  }
  if (filament.present !== true) return { enabled:false, message:`Load filament in T${tool.index} before changing it.` };
  if (filament.officialFilament === true || filament.editable === false) {
    return { enabled:false, message:'Official Snapmaker RFID filament controls its own type and colour.' };
  }
  return { enabled:true, message:'Changes are written to the U1 and verified.' };
}

function u1FilamentConfigControlMarkup(printer, tool = {}) {
  if (printer?.adapterType !== 'snapmaker-u1' || !printer?.capabilities?.filamentTypeControl || !printer?.capabilities?.filamentColorControl) return '';
  if (typeof window !== 'undefined' && window.__PFC_PREACT_DETAIL__)
    return `<div class="u1-filament-config-control" data-preact-toolhead-control="u1-filament" data-tool-index="${Number(tool.index)}"></div>`;
  const filament = tool.filament || {};
  const state = u1FilamentConfigEditState(printer, tool);
  const material = String(filament.material || '').trim();
  const familyOption = filamentColorFamilyOption(filament.colorFamily);
  return `<div class="u1-filament-config-control" data-u1-filament-config-control="${tool.index}">
    <div class="toolhead-dropdown-pair">
      <label>Filament type${filamentTypeSelectMarkup({
        value:material,
        inputAttributes:`data-u1-filament-type-input="${tool.index}"`,
        disabled:!state.enabled,
        placeholder:'Select type'
      })}</label>
      <label>Colour family${colorFamilyDropdownMarkup({ value:familyOption?.value || '', inputAttributes:`data-u1-filament-color-family-input="${tool.index}"`, disabled:!state.enabled, placeholder:'Select colour' })}</label>
    </div>
    <button type="button" class="primary toolhead-action-button" data-u1-filament-config-save="${tool.index}"${state.enabled ? '' : ' disabled'}>Set filament</button>
    ${multiToolControlHelpMarkup(multiToolFilamentHelpText(state.message), `data-u1-filament-config-help="${tool.index}"`)}
  </div>`;
}

function creator5FilamentMaterialOptions(printer) {
  return Array.isArray(printer?.limits?.filamentMaterials)
    ? printer.limits.filamentMaterials.map((item) => String(item || '').trim()).filter(Boolean)
    : [];
}

function creator5FilamentColorOptions(printer) {
  return Array.isArray(printer?.limits?.filamentColors)
    ? printer.limits.filamentColors
      .map((item) => ({
        name:String(item?.name || '').trim(),
        hex:normalizeColor(item?.hex)
      }))
      .filter((item) => item.name && item.hex)
    : [];
}

function creator5FilamentColorOption(printer, value) {
  const color = normalizeColor(value);
  return creator5FilamentColorOptions(printer).find((item) => item.hex === color) || null;
}

function creator5FilamentColorDropdownMarkup(printer, { value = '', toolIndex, disabled = false } = {}) {
  const colors = creator5FilamentColorOptions(printer);
  const selected = creator5FilamentColorOption(printer, value);
  const selectedMarkup = selected
    ? `<span class="color-family-selected"><i class="color-family-square" style="background:${escapeHtml(selected.hex)}"></i><span>${escapeHtml(selected.name)}</span></span>`
    : '<span class="color-family-selected placeholder"><span>Select colour</span></span>';
  return `<details class="color-family-dropdown creator5-color-dropdown${disabled ? ' disabled' : ''}" data-creator5-color-dropdown${disabled ? ' data-disabled="1"' : ''}>
    <summary>${selectedMarkup}<span class="color-family-caret">▾</span></summary>
    <div class="color-family-menu">
      ${colors.map((item) => `<button type="button" class="color-family-option${item.hex === selected?.hex ? ' selected' : ''}" data-creator5-color-option="${escapeHtml(item.hex)}"><i class="color-family-square" style="background:${escapeHtml(item.hex)}"></i><span>${escapeHtml(item.name)}</span></button>`).join('')}
    </div>
    <input type="hidden" data-creator5-filament-color-input="${toolIndex}" value="${escapeHtml(selected?.hex || '')}"${disabled ? ' disabled' : ''}>
  </details>`;
}

function setCreator5FilamentColorDropdownValue(input, printer, value) {
  if (!input) return;
  const dropdown = input.closest('[data-creator5-color-dropdown]');
  const option = creator5FilamentColorOption(printer, value);
  input.value = option?.hex || '';
  if (!dropdown) return;
  const selected = dropdown.querySelector('.color-family-selected');
  if (selected) {
    selected.classList.toggle('placeholder', !option);
    selected.innerHTML = option
      ? `<i class="color-family-square" style="background:${escapeHtml(option.hex)}"></i><span>${escapeHtml(option.name)}</span>`
      : '<span>Select colour</span>';
  }
  dropdown.querySelectorAll('[data-creator5-color-option]').forEach((button) => {
    button.classList.toggle('selected', button.dataset.creator5ColorOption === option?.hex);
  });
}

function bindCreator5FilamentColorDropdowns(root, printer) {
  root?.querySelectorAll('[data-creator5-color-dropdown]').forEach((dropdown) => {
    if (dropdown.dataset.creator5Bound === '1') return;
    dropdown.dataset.creator5Bound = '1';
    bindFilamentColourPopup(dropdown);
    dropdown.querySelectorAll('[data-creator5-color-option]').forEach((button) => {
      button.onclick = () => {
        if (dropdown.dataset.disabled === '1') return;
        const input = dropdown.querySelector('[data-creator5-filament-color-input]');
        setCreator5FilamentColorDropdownValue(input, printer, button.dataset.creator5ColorOption);
        dropdown.open = false;
        input?.dispatchEvent(new Event('change', { bubbles:true }));
      };
    });
    dropdown.addEventListener('toggle', () => {
      if (dropdown.open && dropdown.dataset.disabled === '1') dropdown.open = false;
    });
  });
}

function creator5FilamentConfigControlMarkup(printer, tool = {}) {
  if (printer?.adapterType !== 'flashforge-creator5' || !printer?.capabilities?.filamentTypeControl || !printer?.capabilities?.filamentColorControl) return '';
  if (typeof window !== 'undefined' && window.__PFC_PREACT_DETAIL__)
    return `<div class="creator5-filament-config-control" data-preact-toolhead-control="creator5-filament" data-tool-index="${Number(tool.index)}"></div>`;
  const filament = tool.filament || {};
  const idle = String(printer.status?.status || '').toLowerCase() === 'idle';
  const materials = creator5FilamentMaterialOptions(printer);
  const material = String(filament.material || '').trim();
  const color = normalizeColor(filament.color);
  return `<div class="creator5-filament-config-control" data-creator5-filament-config-control="${tool.index}">
    <div class="toolhead-dropdown-pair">
      <label>Filament type
        <select data-creator5-filament-material-input="${tool.index}"${idle ? '' : ' disabled'}>
          <option value=""${material ? '' : ' selected'}>Select type</option>
          ${materials.map((item) => `<option value="${escapeHtml(item)}"${item === material ? ' selected' : ''}>${escapeHtml(item)}</option>`).join('')}
        </select>
      </label>
      <label>Colour
        ${creator5FilamentColorDropdownMarkup(printer, { value:color || '', toolIndex:tool.index, disabled:!idle })}
      </label>
    </div>
    <button type="button" class="primary toolhead-action-button" data-creator5-filament-config-save="${tool.index}"${idle ? '' : ' disabled'}>Set filament</button>
    ${multiToolControlHelpMarkup(multiToolFilamentHelpText('Changes are written to the printer and verified.'))}
  </div>`;
}

function prusaToolMaterialDesignationMarkup(printer, tool = {}) {
  if (printer?.manufacturer !== 'Prusa' || !printer?.capabilities?.toolMaterialDesignation) return '';
  if (typeof window !== 'undefined' && window.__PFC_PREACT_DETAIL__)
    return `<div class="prusa-tool-filament-control" data-preact-toolhead-control="prusa-filament" data-tool-index="${Number(tool.index)}"></div>`;
  const filament = tool.filament || {};
  const material = filament.materialSource === 'manual'
    ? String(filament.material || '')
    : String(filament.reportedMaterial || filament.material || '');
  const family = filament.colorFamilySource === 'manual'
    ? String(filament.colorFamily || '')
    : String(filament.reportedColorFamily || filament.colorFamily || '');
  const familyOption = filamentColorFamilyOption(family);
  return `<div class="prusa-tool-filament-control" data-prusa-tool-filament-control="${tool.index}">
    <div class="toolhead-dropdown-pair">
      <label>Filament type
        ${filamentTypeSelectMarkup({
          value:material,
          inputAttributes:`data-prusa-tool-material-input="${tool.index}"`,
          placeholder:'Select type'
        })}
      </label>
      <label>Colour family
        ${colorFamilyDropdownMarkup({ value:familyOption?.value || '', inputAttributes:`data-prusa-tool-color-family-input="${tool.index}"`, placeholder:'Select colour' })}
      </label>
    </div>
    <button type="button" class="primary toolhead-action-button" data-prusa-tool-material-save="${tool.index}">Set filament</button>
    ${multiToolControlHelpMarkup(multiToolFilamentHelpText('Set filament saves type and colour in the controller, not on the Prusa printer.'))}
  </div>`;
}


function printerNozzleDiameterOptions(printer) {
  const configured = Array.isArray(printer?.limits?.nozzleDiameters)
    ? printer.limits.nozzleDiameters.map(Number).filter((value) => Number.isFinite(value) && value > 0)
    : [];
  return configured.length ? configured : [0.25, 0.4, 0.6, 0.8];
}

function nozzleDiameterSelectMarkup({ options = [], value = '', inputAttributes = '', placeholder = 'Select nozzle size' } = {}) {
  const normalized = [...new Set(options.map(Number).filter((item) => Number.isFinite(item) && item > 0))].sort((a, b) => a - b);
  const selected = Number(value);
  const selectedValue = Number.isFinite(selected)
    && selected > 0
    && normalized.some((item) => Math.abs(item - selected) < 0.0001)
      ? selected
      : null;
  return `<select ${inputAttributes}>
    <option value=""${selectedValue == null ? ' selected' : ''}>${escapeHtml(placeholder)}</option>
    ${normalized.map((item) => `<option value="${escapeHtml(item)}"${selectedValue != null && Math.abs(item - selectedValue) < 0.0001 ? ' selected' : ''}>${escapeHtml(item)} mm</option>`).join('')}
  </select>`;
}

function toolNozzleDesignationMarkup(printer, tool = {}, toolCount = 1) {
  if (!printer?.capabilities?.toolNozzleDesignation || Number(toolCount) <= 1) return '';
  if (typeof window !== 'undefined' && window.__PFC_PREACT_DETAIL__) {
    const kind=['prusa-core-one-plus','flashforge-creator5'].includes(printer.adapterType)?' primary-nozzle':'';
    return `<div class="material-designation-control nozzle-designation-control tool-nozzle-control${kind}" data-preact-toolhead-control="tool-nozzle" data-tool-index="${Number(tool.index)}"></div>`;
  }
  const effective = Number(tool.nozzleDiameter);
  const value = Number.isFinite(effective) && effective > 0 ? effective : '';
  const reported = Number(tool.reportedNozzleDiameter);
  const hasReported = Number.isFinite(reported) && reported > 0;
  const options = printerNozzleDiameterOptions(printer);
  const creator5 = printer.adapterType === 'flashforge-creator5';
  const coreOnePlus = printer.adapterType === 'prusa-core-one-plus';
  const compactClass = creator5 ? ' creator5-tool-nozzle-control' : coreOnePlus ? ' prusa-tool-nozzle-control' : '';
  const nozzleHelpDetail = creator5
    ? 'Creator 5 firmware does not reliably report the installed nozzle size, so assign the fitted nozzle size in the controller.'
    : hasReported
      ? `Assign saves a controller override of the ${nozzleDiameterText(reported)} value reported by PrusaLink.`
      : 'Assign saves the fitted nozzle size in the controller when PrusaLink does not report it.';
  const helpMarkup = multiToolControlHelpMarkup(multiToolNozzleHelpText(nozzleHelpDetail));
  return `<div class="material-designation-control nozzle-designation-control tool-nozzle-control${compactClass}" data-tool-nozzle-control="${tool.index}">
    <label>Physical T${tool.index} nozzle
      ${nozzleDiameterSelectMarkup({
        options,
        value,
        inputAttributes:`data-tool-nozzle-input="${tool.index}"`,
        placeholder:'Select nozzle size'
      })}
    </label>
    <div class="mini-actions">
      <button type="button" class="${coreOnePlus || creator5 ? 'primary' : 'secondary'} toolhead-action-button" data-tool-nozzle-save="${tool.index}">Assign</button>
      ${coreOnePlus || creator5 ? '' : `<button type="button" class="secondary" data-tool-nozzle-clear="${tool.index}">Clear</button>`}
    </div>
    ${helpMarkup}
  </div>`;
}

function flashForgeMaterialDesignationMarkup(printer, filament = {}) {
  if (!printer?.capabilities?.materialDesignation) return '';
  if (typeof window !== 'undefined' && window.__PFC_PREACT_DETAIL__)
    return '<div class="material-designation-control" data-preact-toolhead-control="controller-filament" data-tool-index="0"></div>';
  const manualValue = filament.materialSource === 'manual'
    ? String(filament.material || '')
    : String(printer.materialDesignation || '');
  const manualFamily = filament.colorFamilySource === 'manual'
    ? String(filament.colorFamily || '')
    : String(printer.materialColorFamilyDesignation || '');
  const familyOption = filamentColorFamilyOption(manualFamily);
  const reported = filament.reportedMaterial || (filament.materialSource === 'printer' ? filament.material : null);
  return `<div class="material-designation-control">
    <div class="material-designation-fields toolhead-dropdown-pair">
      <label>Controller material type
        ${filamentTypeSelectMarkup({
          value:manualValue,
          inputAttributes:'data-material-designation-input',
          placeholder:'Select type'
        })}
      </label>
      <label>Controller colour family
        ${colorFamilyDropdownMarkup({ value:familyOption?.value || '', inputAttributes:'data-material-color-family-input', placeholder:'Select colour family' })}
      </label>
    </div>
    <div class="mini-actions ad5m-material-actions"><button type="button" class="primary toolhead-action-button" data-material-designation-save>Set filament</button></div>
    <div class="field-help">The colour family is used for automatic queue compatibility. Exact shade selection is not required.${reported ? ` Printer currently reports material ${escapeHtml(reported)}.` : ''}</div>
  </div>`;
}

function flashForgeNozzleDesignationMarkup(printer, tool = {}) {
  if (!printer?.capabilities?.nozzleDesignation) return '';
  if (typeof window !== 'undefined' && window.__PFC_PREACT_DETAIL__)
    return `<div class="material-designation-control nozzle-designation-control" data-preact-toolhead-control="controller-nozzle" data-tool-index="${Number(tool.index||0)}"></div>`;
  const manualValue = tool.nozzleDiameterSource === 'manual' && Number.isFinite(Number(tool.nozzleDiameter))
    ? Number(tool.nozzleDiameter)
    : (Number.isFinite(Number(printer.nozzleDiameterDesignation)) ? Number(printer.nozzleDiameterDesignation) : '');
  const reported = Number.isFinite(Number(tool.reportedNozzleDiameter)) && Number(tool.reportedNozzleDiameter) > 0
    ? Number(tool.reportedNozzleDiameter)
    : null;
  const options = printerNozzleDiameterOptions(printer);
  const coreOnePlus = printer.adapterType === 'prusa-core-one-plus';
  const ad5m = printer.adapterType === 'flashforge-ad5m';
  const singleAction = coreOnePlus || ad5m;
  const unavailableHelp = printer?.manufacturer === 'Prusa'
    ? 'PrusaLink may not report every installed nozzle size, so this controller designation is used when a supported single-tool Prusa model needs an explicit nozzle value.'
    : 'FlashForge firmware does not reliably report the installed nozzle size, so choose the fitted nozzle from the supported sizes whenever you change it.';
  const selector = nozzleDiameterSelectMarkup({
    options,
    value:manualValue || reported || '',
    inputAttributes:'data-nozzle-designation-input',
    placeholder:'Select nozzle size'
  });
  return `<div class="material-designation-control nozzle-designation-control">
    <label>Controller nozzle designation
      ${selector}
    </label>
    <div class="mini-actions${coreOnePlus ? ' prusa-nozzle-actions' : ad5m ? ' ad5m-nozzle-actions' : ''}"><button type="button" class="${singleAction ? 'primary' : 'secondary'} toolhead-action-button" data-nozzle-designation-save>Assign</button>${singleAction ? '' : '<button type="button" class="secondary" data-nozzle-designation-clear>Clear</button>'}</div>
    <div class="field-help">Stored by Print Farm Controller for this printer and used by automatic queue compatibility.${reported ? ` Printer currently reports ${escapeHtml(nozzleDiameterText(reported))}.` : ` ${escapeHtml(unavailableHelp)}`}</div>
  </div>`;
}

function toolConfigurationMarkup(printer, limits = {}) {
  if (!printer?.capabilities?.toolConfiguration) return '';
  const options = Array.isArray(limits.toolConfigurations) ? limits.toolConfigurations : [];
  if (!options.length) return '';
  const current = options.some((option) => Number(option.count) === Number(printer.configuredToolCount))
    ? Number(printer.configuredToolCount)
    : Number(limits.toolCount || options[0].count);
  const hasFixedMapping = options.some((option) => option.mappingMode === 'fixed-tool-index');
  return `<div class="material-designation-control tool-configuration-control">
    <label>Installed tool system
      <select data-tool-configuration-input>
        ${options.map((option) => `<option value="${Number(option.count)}"${Number(option.count) === current ? ' selected' : ''}>${escapeHtml(option.label || `${option.count} tools`)}</option>`).join('')}
      </select>
    </label>
    <div class="mini-actions"><button type="button" class="secondary" data-tool-configuration-save>Save tool configuration</button></div>
    <div class="field-help">Use this after changing the physical tool system on the printer. It changes controller scheduling, tool-count and model-limit rules only; it does not modify printer firmware.${hasFixedMapping ? ' Fixed-index tool configurations retain the tool numbers selected by the sliced file.' : ''}</div>
  </div>`;
}

function nozzleDiameterText(value) {
  const diameter = Number(value);
  return Number.isFinite(diameter) && diameter > 0 ? `${diameter.toFixed(1)} mm nozzle` : 'nozzle size unknown';
}

function toolOffsetText(offset) {
  if (!Array.isArray(offset) || offset.length < 3) return 'offset unavailable';
  const values = offset.slice(0, 3).map(Number);
  if (!values.every(Number.isFinite)) return 'offset unavailable';
  return `X ${values[0].toFixed(2)} · Y ${values[1].toFixed(2)} · Z ${values[2].toFixed(2)} mm`;
}

function toolCalibrationStateText(calibration = {}) {
  if (calibration.available === false) return 'Calibration status unavailable';
  const state = String(calibration.state || 'idle').trim().replace(/_/g, ' ');
  if (!state || state === 'idle') return 'Idle · ready to start';
  return state.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function calibrationResultText(result) {
  if (!Array.isArray(result) || result.length < 3) return 'Not probed in this session';
  const values = result.slice(0, 3).map(Number);
  if (!values.every(Number.isFinite)) return 'Probe result unavailable';
  return `Measured X ${values[0].toFixed(2)} · Y ${values[1].toFixed(2)} · Z ${values[2].toFixed(2)} mm`;
}

function calibrationCleaningToolIndex(calibration = {}) {
  const state = String(calibration.state || '').trim().toLowerCase();
  const match = state.match(/^extruder(\d*)_nozzle_clean$/);
  if (!match) return null;
  return match[1] === '' ? 0 : Number(match[1]);
}

function calibrationCleanText(tool = {}, calibration = {}) {
  const activeClean = calibrationCleaningToolIndex(calibration);
  if (activeClean === Number(tool.index)) return 'At front · waiting for you to clean nozzle';
  if (tool.nozzleClean === true) return 'Cleaning stage completed';
  if (tool.nozzleClean === false) return 'Not prepared for cleaning';
  return 'Cleaning status unavailable';
}

async function flashForgeFileMaterialCheck(printer, fileName) {
  if (printer?.adapterType !== 'flashforge-ad5m' || !printer?.materialDesignation) return null;
  return api(`/api/printers/${encodeURIComponent(printer.id)}/file-material?fileName=${encodeURIComponent(fileName)}`);
}

function flashForgeFileMaterialText(check, { queue = false } = {}) {
  if (!check) return '';
  if (check.mismatch) {
    return `MATERIAL MISMATCH
File requires: ${check.requiredMaterial}
Printer designated: ${check.designatedMaterial}

${queue ? 'This job will be held as Needs review and will not start unattended until the designation matches and you recheck it.' : 'You can continue only by confirming this warning.'}`;
  }
  if (check.requiredMaterial) return `Material check: ${check.requiredMaterial} file · ${check.designatedMaterial || 'no manual designation'} loaded designation`;
  return `Material check: file requirement unknown. ${check.warning || 'No reliable filament metadata is available for this file.'}`;
}

function materialPreflightText(printer) {
  if (printer?.adapterType !== 'snapmaker-u1') return '';
  if (!printer?.capabilities?.materialStatus || !Array.isArray(printer.status?.tools)) return '';
  const tools = printer.status.tools;
  if (!tools.some((tool) => tool.filament?.present !== null || tool.filament?.metadataAvailable)) return '';
  const lines = tools.map((tool) => {
    const filament = tool.filament || {};
    const presence = filament.present === true ? 'filament detected' : filament.present === false ? 'NO FILAMENT' : 'sensor unknown';
    const material = filament.metadataAvailable ? filamentMaterialName(filament) : 'material unknown';
    const colorText = filamentColorText(filament.color);
    const color = colorText ? ` · ${colorText}` : '';
    const source = filament.materialSource === 'manual' ? ' · manually assigned' : filament.materialSource === 'rfid' ? ' · RFID' : '';
    return `T${tool.index}: ${presence} · ${material}${color}${source}`;
  });
  return `U1 material preflight:
${lines.join('\n')}

This is advisory: the controller does not block the job because a stored G-code file may use only a subset of the four U1 tools.`;
}

function normalizeColor(value) {
  const text = String(value || '').trim().toUpperCase();
  return /^#[0-9A-F]{6}$/.test(text) ? text : null;
}

function normalizedMaterial(value) {
  return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9+_-]/g, '');
}

function defaultU1ToolMap(printer, setup) {
  const physicalTools = Array.isArray(printer.status?.tools) ? printer.status.tools : [];
  const mapping = {};
  const usedPhysical = new Set();
  const nozzleMatch = (physical, logical) => {
    const wanted = Number(logical?.nozzleDiameter);
    const actual = Number(physical?.nozzleDiameter);
    return !Number.isFinite(wanted) || !Number.isFinite(actual) || Math.abs(wanted - actual) < 0.001;
  };
  for (const logical of setup.logicalTools || []) {
    const wantedColor = normalizeColor(logical.color);
    let selected = null;
    if (wantedColor) {
      selected = physicalTools.find((tool) => tool.filament?.present === true && normalizeColor(tool.filament?.color) === wantedColor && nozzleMatch(tool, logical) && !usedPhysical.has(tool.index));
      if (!selected) selected = physicalTools.find((tool) => tool.filament?.present === true && normalizeColor(tool.filament?.color) === wantedColor && !usedPhysical.has(tool.index));
      if (!selected) selected = physicalTools.find((tool) => tool.filament?.present === true && normalizeColor(tool.filament?.color) === wantedColor);
    }
    if (!selected && logical.index < 4) selected = physicalTools.find((tool) => tool.index === logical.index && nozzleMatch(tool, logical) && !usedPhysical.has(tool.index));
    if (!selected) selected = physicalTools.find((tool) => tool.filament?.present === true && nozzleMatch(tool, logical) && !usedPhysical.has(tool.index));
    if (!selected && logical.index < 4) selected = physicalTools.find((tool) => tool.index === logical.index && !usedPhysical.has(tool.index));
    if (!selected) selected = physicalTools.find((tool) => tool.filament?.present === true && !usedPhysical.has(tool.index));
    if (!selected) selected = physicalTools.find((tool) => !usedPhysical.has(tool.index));
    if (!selected) selected = physicalTools[0] || { index:0 };
    mapping[logical.index] = selected.index;
    usedPhysical.add(selected.index);
  }
  return mapping;
}

function physicalToolChoiceMarkup(tool, { summary = false, selected = false } = {}) {
  const filament = tool?.filament || {};
  const material = filamentMaterialName(filament);
  const color = materialSwatchColor(filament);
  const colorText = filamentColorText(filament.color);
  const presence = filamentPresenceText(filament);
  const nozzle = nozzleDiameterText(tool?.nozzleDiameter);
  const swatch = `<span class="material-swatch${color ? '' : ' unknown'}"${color ? ` style="background:${escapeHtml(color)}"` : ''} title="${escapeHtml(color ? 'Configured filament colour' : 'Colour unknown')}"></span>`;
  const details = [presence, colorText, nozzle].filter(Boolean).join(' · ');
  const text = `<span class="tool-map-choice-text"><strong>T${tool.index} · ${escapeHtml(material)}</strong><small>${escapeHtml(details)}</small></span>`;
  if (summary) return `<span class="tool-map-selected">${swatch}${text}</span><span class="tool-map-caret" aria-hidden="true">▾</span>`;
  return `<button type="button" class="tool-map-option${selected ? ' selected' : ''}" data-tool-map-option="${tool.index}">${swatch}${text}</button>`;
}

function physicalToolPickerMarkup(logicalIndex, physicalTools, selectedIndex) {
  const selectedTool = physicalTools.find((tool) => Number(tool.index) === Number(selectedIndex)) || physicalTools[0] || { index:0, filament:{} };
  const options = physicalTools.map((tool) => physicalToolChoiceMarkup(tool, { selected:Number(tool.index) === Number(selectedIndex) })).join('');
  return `<input type="hidden" data-tool-map="${logicalIndex}" value="${selectedTool.index}">
    <details class="tool-map-picker" data-tool-map-picker="${logicalIndex}">
      <summary data-tool-map-summary>${physicalToolChoiceMarkup(selectedTool, { summary:true })}</summary>
      <div class="tool-map-menu">${options}</div>
    </details>`;
}

function u1MappingAssessment(printer, setup, toolMap) {
  const physicalTools = Array.isArray(printer.status?.tools) ? printer.status.tools : [];
  const warnings = [];
  const errors = [];
  const assigned = new Map();
  for (const logical of setup.logicalTools || []) {
    const physicalIndex = Number(toolMap[logical.index]);
    const physical = physicalTools.find((tool) => Number(tool.index) === physicalIndex);
    if (!physical) {
      errors.push(`File T${logical.index} has no valid physical U1 head selected.`);
      continue;
    }
    const prior = assigned.get(physicalIndex);
    if (prior) {
      const priorColor = normalizeColor(prior.color);
      const currentColor = normalizeColor(logical.color);
      if (!priorColor || !currentColor || priorColor !== currentColor) {
        errors.push(`Physical T${physicalIndex} is assigned to multiple file tools with different or unknown colours.`);
      }
    } else {
      assigned.set(physicalIndex, logical);
    }

    const filament = physical.filament || {};
    if (filament.present === false) warnings.push(`Physical T${physicalIndex} is required for file T${logical.index}, but no filament is detected.`);
    const wantedColor = normalizeColor(logical.color);
    const loadedColor = normalizeColor(filament.color);
    if (wantedColor && loadedColor && wantedColor !== loadedColor) warnings.push(`File T${logical.index} requests ${wantedColor}, but physical T${physicalIndex} is configured as ${loadedColor}.`);
    const wantedMaterial = normalizedMaterial(logical.material);
    const loadedMaterial = normalizedMaterial(filament.material);
    if (wantedMaterial && loadedMaterial && wantedMaterial !== loadedMaterial) warnings.push(`File T${logical.index} requests ${logical.material}, but physical T${physicalIndex} is configured as ${filament.material}.`);
    const wantedNozzle = Number(logical.nozzleDiameter);
    const loadedNozzle = Number(physical.nozzleDiameter);
    if (Number.isFinite(wantedNozzle) && Number.isFinite(loadedNozzle) && Math.abs(wantedNozzle - loadedNozzle) >= 0.001) {
      warnings.push(`File T${logical.index} requests a ${wantedNozzle.toFixed(1)} mm nozzle, but physical T${physicalIndex} has a ${loadedNozzle.toFixed(1)} mm nozzle.`);
    }
  }
  return { warnings:[...new Set(warnings)], errors:[...new Set(errors)] };
}

function defaultBambuMaterialMap(setup) {
  const sources = (setup.materialSources || []).filter((source) => source.present !== false);
  const mapping = {};
  const used = new Set();
  for (const logical of setup.logicalTools || []) {
    const wantedMaterial = normalizedMaterial(logical.material);
    const wantedFamily = filamentColorFamilyOption(logical.colorFamily)?.value || filamentColorFamilyFromHex(logical.color);
    let selected = sources.find((source) => !used.has(source.protocolIndex)
      && (!wantedMaterial || normalizedMaterial(source.material) === wantedMaterial)
      && (!wantedFamily || filamentSourceFamily(source) === wantedFamily));
    if (!selected) selected = sources.find((source) => !used.has(source.protocolIndex) && (!wantedMaterial || normalizedMaterial(source.material) === wantedMaterial));
    if (!selected) selected = sources.find((source) => !used.has(source.protocolIndex));
    if (!selected) selected = sources[0];
    if (selected) { mapping[logical.index] = selected.protocolIndex; used.add(selected.protocolIndex); }
  }
  return mapping;
}

function bambuMappingAssessment(setup, materialMap) {
  const sources = setup.materialSources || [];
  const warnings = [];
  const errors = [];
  const used = new Set();
  for (const logical of setup.logicalTools || []) {
    const protocolIndex = Number(materialMap[logical.index]);
    const source = sources.find((item) => Number(item.protocolIndex) === protocolIndex);
    if (!source) { errors.push(`File T${logical.index} has no valid material source selected.`); continue; }
    if (source.present === false) errors.push(`${source.label} is empty.`);
    if (used.has(protocolIndex)) errors.push(`${source.label} is assigned more than once.`);
    used.add(protocolIndex);
    const wantedMaterial = normalizedMaterial(logical.material);
    const loadedMaterial = normalizedMaterial(source.material);
    if (wantedMaterial && loadedMaterial && wantedMaterial !== loadedMaterial) warnings.push(`File T${logical.index} requests ${logical.material}, but ${source.label} contains ${source.material}.`);
    const wantedFamily = filamentColorFamilyOption(logical.colorFamily)?.value || filamentColorFamilyFromHex(logical.color);
    const loadedFamily = filamentSourceFamily(source);
    if (wantedFamily && loadedFamily && wantedFamily !== loadedFamily) {
      warnings.push(`File T${logical.index} requests ${filamentColorFamilyLabel(filamentColorFamilyOption(wantedFamily))}, but ${source.label} contains ${filamentColorFamilyLabel(filamentColorFamilyOption(loadedFamily))}.`);
    }
  }
  return { warnings:[...new Set(warnings)], errors:[...new Set(errors)] };
}

function renderBambuPrintSetup(printer, setup, fileName, mode = 'print') {
  const panel = printerDetail.querySelector('#printSetupPanel');
  if (!panel) return;
  const queueMode = mode === 'queue';
  const mapping = defaultBambuMaterialMap(setup);
  const sources = setup.materialSources || [];
  const rows = (setup.logicalTools || []).map((logical) => {
    const label = [logical.material || 'material unknown', logical.color || 'colour unknown'].filter(Boolean).join(' · ');
    const options = sources.map((source) => {
      const family = filamentColorFamilyOption(filamentSourceFamily(source));
      const colourText = family ? filamentColorFamilyLabel(family) : 'colour unknown';
      return `<option value="${source.protocolIndex}"${Number(mapping[logical.index]) === Number(source.protocolIndex) ? ' selected' : ''}${source.present === false ? ' disabled' : ''}>${escapeHtml(`${source.label} · ${source.present === false ? 'empty' : `${source.material || 'unknown'} · ${colourText}`}`)}</option>`;
    }).join('');
    return `<div class="tool-map-row"><div class="tool-map-file"><strong>File T${logical.index}</strong><span>${escapeHtml(label)}</span></div><label>Material source<select data-bambu-material-map="${logical.index}">${options}</select></label></div>`;
  }).join('');
  panel.innerHTML = `<div class="print-setup-head"><div><strong>${queueMode ? 'Queue setup' : 'Print setup'}</strong><span>${escapeHtml(fileName)}</span></div><button type="button" class="icon" data-print-setup-close>×</button></div>
    <div class="field-help">Map each filament used by the file to a loaded AMS/AMS Lite slot. The external spool is available for single-material printing.</div>
    ${setup.warning ? `<div class="file-warning">${escapeHtml(setup.warning)}</div>` : ''}
    <div class="tool-map-grid">${rows || '<div class="file-warning">No reliable filament requirements were found. The printer will use its default external-spool path.</div>'}</div>
    <div id="printSetupAssessment" class="print-setup-assessment"></div>
    <div class="actions"><button type="button" class="secondary" data-print-setup-close>Cancel</button><button type="button" class="primary" data-print-setup-start>${queueMode ? 'Add to queue' : 'Start print'}</button></div>`;
  panel.classList.remove('hidden');
  const currentMap = () => Object.fromEntries([...panel.querySelectorAll('[data-bambu-material-map]')].map((select) => [select.dataset.bambuMaterialMap, Number(select.value)]));
  const refresh = () => {
    const assessment = bambuMappingAssessment(setup, currentMap());
    if (setup.amsMappingSupported === false) assessment.errors.push('Bambu multi-material AMS/AMS Lite printing requires a sliced .3mf project file.');
    const target = panel.querySelector('#printSetupAssessment');
    target.textContent = [...assessment.errors.map((value) => `BLOCK: ${value}`), ...assessment.warnings.map((value) => `Warning: ${value}`)].join('\n');
    target.classList.toggle('has-errors', assessment.errors.length > 0);
    panel.querySelector('[data-print-setup-start]').disabled = assessment.errors.length > 0;
  };
  panel.querySelectorAll('[data-bambu-material-map]').forEach((select) => select.addEventListener('change', refresh));
  panel.querySelectorAll('[data-print-setup-close]').forEach((button) => button.onclick = () => panel.classList.add('hidden'));
  panel.querySelector('[data-print-setup-start]').onclick = async () => {
    const materialMap = currentMap();
    const assessment = bambuMappingAssessment(setup, materialMap);
    if (assessment.errors.length) return;
    const options = {
      levelingBeforePrint:printerDetail.querySelector('#levelBeforePrint')?.checked ?? false,
      flowCalibrationBeforePrint:printerDetail.querySelector('#flowCalibrationBeforePrint')?.checked ?? false,
      materialMap,
      usedLogicalTools:setup.referencedTools || []
    };
    if (!confirm(`${queueMode ? 'Add to queue' : 'Start'} ${fileName} ${queueMode ? `for ${printer.name}` : `on ${printer.name}`}?${assessment.warnings.length ? `\n\n${assessment.warnings.join('\n')}` : ''}`)) return;
    try {
      if (queueMode) await addPrintQueueJob(printer, fileName, options);
      else await command(printer.id, 'print', { fileName, ...options });
      printerDialog.close();
      if (queueMode) openQueueAfterPrinterDetails();
    } catch (error) { showError(error); }
  };
  refresh();
  panel.scrollIntoView({ behavior:'smooth', block:'nearest' });
}

function creator5MappingAssessment(printer, setup, toolMap) {
  const physicalTools = Array.isArray(printer.status?.tools) ? printer.status.tools : [];
  const warnings = [];
  const errors = [];
  const used = new Set();
  for (const logical of setup.logicalTools || []) {
    const physicalIndex = Number(toolMap[logical.index]);
    const physical = physicalTools.find((tool) => Number(tool.index) === physicalIndex);
    if (!physical) {
      errors.push(`File T${logical.index} has no valid Creator 5 toolhead selected.`);
      continue;
    }
    if (used.has(physicalIndex)) errors.push(`Creator 5 T${physicalIndex} is assigned to more than one file tool.`);
    used.add(physicalIndex);
    const filament = physical.filament || {};
    if (filament.present === false) warnings.push(`Creator 5 T${physicalIndex} is required for file T${logical.index}, but no filament is detected.`);
    const wantedMaterial = normalizedMaterial(logical.material);
    const loadedMaterial = normalizedMaterial(filament.material);
    if (wantedMaterial && loadedMaterial && wantedMaterial !== loadedMaterial) {
      warnings.push(`File T${logical.index} requests ${logical.material}, but Creator 5 T${physicalIndex} contains ${filament.material}.`);
    }
    const wantedColor = normalizeColor(logical.color);
    const loadedColor = normalizeColor(filament.color);
    if (wantedColor && loadedColor && wantedColor !== loadedColor) {
      warnings.push(`File T${logical.index} requests ${wantedColor}, but Creator 5 T${physicalIndex} contains ${loadedColor}.`);
    }
    const wantedNozzle = Number(logical.nozzleDiameter);
    const loadedNozzle = Number(physical.nozzleDiameter);
    if (Number.isFinite(wantedNozzle) && Number.isFinite(loadedNozzle) && Math.abs(wantedNozzle - loadedNozzle) >= 0.001) {
      warnings.push(`File T${logical.index} requests a ${wantedNozzle.toFixed(1)} mm nozzle, but Creator 5 T${physicalIndex} is designated ${loadedNozzle.toFixed(1)} mm.`);
    }
  }
  return { warnings:[...new Set(warnings)], errors:[...new Set(errors)] };
}

function renderCreator5PrintSetup(printer, setup, fileName, mode = 'print') {
  const panel = printerDetail.querySelector('#printSetupPanel');
  if (!panel) return;
  const queueMode = mode === 'queue';
  const physicalTools = Array.isArray(printer.status?.tools) ? printer.status.tools : [];
  const mapping = defaultU1ToolMap(printer, setup);
  const logicalTools = Array.isArray(setup.logicalTools) ? setup.logicalTools : [];
  const rows = logicalTools.map((logical) => {
    const fileLabel = [
      logical.material || 'material unknown',
      logical.color || 'colour unknown',
      logical.nozzleDiameter != null ? nozzleDiameterText(logical.nozzleDiameter) : null
    ].filter(Boolean).join(' · ');
    return `<div class="tool-map-row" data-tool-map-row="${logical.index}">
      <div class="tool-map-file"><strong>File T${logical.index}</strong><span>${escapeHtml(fileLabel)}</span></div>
      <label>Creator 5 toolhead${physicalToolPickerMarkup(logical.index, physicalTools, mapping[logical.index])}</label>
    </div>`;
  }).join('');
  const slotSummary = physicalTools.map((tool) => {
    const filament = tool.filament || {};
    return `<div class="tool-map-file"><strong>T${tool.index}</strong><span>${escapeHtml([filamentMaterialName(filament), filamentColorText(filament.color), filamentPresenceText(filament)].filter(Boolean).join(' · '))}</span></div>`;
  }).join('');
  panel.innerHTML = `<div class="print-setup-head"><div><strong>${queueMode ? 'Queue setup' : 'Print setup'}</strong><span>${escapeHtml(fileName)}</span></div><button type="button" class="icon" data-print-setup-close>×</button></div>
    <div class="field-help">Creator 5 uses four independent physical toolheads/material slots. Controller-managed Print Library jobs can map sliced logical tools to the loaded toolheads automatically.</div>
    ${setup.warning ? `<div class="file-warning">${escapeHtml(setup.warning)}</div>` : ''}
    <div class="tool-map-grid">${rows || `<div class="creator5-slot-summary">${slotSummary || '<div class="subtle">Live toolhead material data is unavailable.</div>'}</div>`}</div>
    <label class="checkbox-label"><input type="checkbox" id="printSetupTimeLapse"> <span>Timelapse</span></label>
    <div id="printSetupAssessment" class="print-setup-assessment"></div>
    <div class="actions"><button type="button" class="secondary" data-print-setup-close>Cancel</button><button type="button" class="primary" data-print-setup-start>${queueMode ? 'Add to queue' : 'Start print'}</button></div>`;
  panel.classList.remove('hidden');

  const currentMap = () => {
    const toolMap = {};
    panel.querySelectorAll('[data-tool-map]').forEach((input) => { toolMap[Number(input.dataset.toolMap)] = Number(input.value); });
    return toolMap;
  };
  const refresh = () => {
    const assessment = creator5MappingAssessment(printer, setup, currentMap());
    const target = panel.querySelector('#printSetupAssessment');
    target.textContent = [...assessment.errors.map((text) => `BLOCK: ${text}`), ...assessment.warnings.map((text) => `Warning: ${text}`)].join('\n');
    target.classList.toggle('has-errors', assessment.errors.length > 0);
    panel.querySelector('[data-print-setup-start]').disabled = assessment.errors.length > 0;
  };
  panel.querySelectorAll('[data-tool-map]').forEach((input) => input.addEventListener('change', refresh));
  panel.querySelectorAll('[data-tool-map-option]').forEach((option) => option.addEventListener('click', () => {
    const picker = option.closest('[data-tool-map-picker]');
    const logicalIndex = Number(picker?.dataset.toolMapPicker);
    const input = panel.querySelector(`[data-tool-map="${logicalIndex}"]`);
    const selectedTool = physicalTools.find((tool) => Number(tool.index) === Number(option.dataset.toolMapOption));
    if (!picker || !input || !selectedTool) return;
    input.value = String(selectedTool.index);
    picker.querySelector('[data-tool-map-summary]').innerHTML = physicalToolChoiceMarkup(selectedTool, { summary:true });
    picker.querySelectorAll('[data-tool-map-option]').forEach((item) => item.classList.toggle('selected', item === option));
    picker.open = false;
    input.dispatchEvent(new Event('change', { bubbles:true }));
  }));
  panel.querySelectorAll('[data-print-setup-close]').forEach((button) => button.onclick = () => panel.classList.add('hidden'));
  panel.querySelector('[data-print-setup-start]').onclick = async () => {
    const toolMap = currentMap();
    const assessment = creator5MappingAssessment(printer, setup, toolMap);
    if (assessment.errors.length) return;
    const leveling = printerDetail.querySelector('#levelBeforePrint')?.checked ?? false;
    const flowCalibration = printerDetail.querySelector('#flowCalibrationBeforePrint')?.checked ?? false;
    const timeLapse = panel.querySelector('#printSetupTimeLapse')?.checked ?? false;
    const warningText = assessment.warnings.length ? `\n\n${assessment.warnings.join('\n')}` : '';
    const defaultsWarning = !logicalTools.length ? '\n\nThis printer-local file does not expose its sliced tool requirements, so the Creator 5 will use the mapping/defaults stored with the file.' : '';
    if (!confirm(`${queueMode ? 'Add to queue' : 'Start'} ${fileName} ${queueMode ? `for ${printer.name}` : `on ${printer.name}`}?\n\nBed levelling: ${leveling ? 'yes' : 'no'}\nFlow calibration: ${flowCalibration ? 'yes' : 'no'}\nTimelapse: ${timeLapse ? 'yes' : 'no'}${defaultsWarning}${warningText}`)) return;
    const options = {
      levelingBeforePrint:leveling,
      flowCalibrationBeforePrint:flowCalibration,
      timeLapseBeforePrint:timeLapse,
      toolMap:Object.keys(toolMap).length ? toolMap : null,
      usedLogicalTools:setup.referencedTools || logicalTools.map((tool) => tool.index),
      logicalTools
    };
    try {
      if (queueMode) await addPrintQueueJob(printer, fileName, options);
      else await command(printer.id, 'print', { fileName, ...options });
      printerDialog.close();
      if (queueMode) openQueueAfterPrinterDetails();
    } catch (error) { showPrinterDetailError(error); }
  };
  refresh();
  panel.scrollIntoView({ behavior:'smooth', block:'nearest' });
}

function renderU1PrintSetup(printer, setup, fileName, mode = 'print') {
  const panel = printerDetail.querySelector('#printSetupPanel');
  if (!panel) return;
  const queueMode = mode === 'queue';
  const physicalTools = Array.isArray(printer.status?.tools) ? printer.status.tools : [];
  const mapping = defaultU1ToolMap(printer, setup);
  const printPreferences = printer.status?.printPreferences || {};
  const timeLapseDefault = printPreferences.timeLapseCamera === true;
  const autoReplenishDefault = printPreferences.autoReplenishFilament !== false;
  const entangleDefault = printPreferences.filamentEntangleDetect === true;
  const entangleSensitivity = ['low', 'medium', 'high'].includes(String(printPreferences.filamentEntangleSensitivity || '').toLowerCase())
    ? String(printPreferences.filamentEntangleSensitivity).toLowerCase()
    : 'medium';
  const rows = (setup.logicalTools || []).map((logical) => {
    const fileLabel = [logical.material || 'material unknown', logical.color || 'colour unknown', logical.nozzleDiameter != null ? nozzleDiameterText(logical.nozzleDiameter) : null, logical.weightGrams != null ? `${Number(logical.weightGrams).toFixed(1)} g` : null].filter(Boolean).join(' · ');
    const picker = physicalToolPickerMarkup(logical.index, physicalTools, mapping[logical.index]);
    return `<div class="tool-map-row" data-tool-map-row="${logical.index}">
      <div class="tool-map-file"><strong>File T${logical.index}</strong><span>${escapeHtml(fileLabel)}</span></div>
      <label>Physical head${picker}</label>
    </div>`;
  }).join('');
  panel.innerHTML = `<div class="print-setup-head"><div><strong>${queueMode ? 'Queue setup' : 'Print setup'}</strong><span>${escapeHtml(fileName)}</span></div><button type="button" class="icon" data-print-setup-close>×</button></div>
    <div class="field-help">Map each logical tool used by the G-code to one of the U1's four physical heads. Exact loaded-colour matches are selected automatically where possible.</div>
    ${setup.warning ? `<div class="file-warning">${escapeHtml(setup.warning)}</div>` : ''}
    <div class="tool-map-grid">${rows || '<div class="subtle">No tool information was found; T0 will be used by the printer defaults.</div>'}</div>
    <div class="u1-print-options">
      <div class="u1-print-options-head"><strong>U1 print options</strong><span>${queueMode ? 'Saved with this queued job and applied when it starts' : 'Applied immediately before the print starts'}</span></div>
      <div class="u1-print-options-grid">
        <label class="checkbox-label"><input type="checkbox" id="printSetupTimeLapse"${timeLapseDefault ? ' checked' : ''}${printer.cameraAvailable === false ? ' disabled' : ''}> <span>Timelapse</span></label>
        <label class="checkbox-label"><input type="checkbox" id="printSetupAutoReplenish"${autoReplenishDefault ? ' checked' : ''}> <span>Auto filament replenishment</span></label>
        <label class="checkbox-label"><input type="checkbox" id="printSetupEntangle"${entangleDefault ? ' checked' : ''}> <span>Filament entanglement detection</span></label>
        <label class="u1-entangle-sensitivity" for="printSetupEntangleSensitivity">Entanglement sensitivity
          <select id="printSetupEntangleSensitivity"${entangleDefault ? '' : ' disabled'}>
            <option value="low"${entangleSensitivity === 'low' ? ' selected' : ''}>Low</option>
            <option value="medium"${entangleSensitivity === 'medium' ? ' selected' : ''}>Medium</option>
            <option value="high"${entangleSensitivity === 'high' ? ' selected' : ''}>High</option>
          </select>
        </label>
      </div>
      <div class="field-help">Auto replenishment uses the U1's native runout handoff logic and still depends on a compatible loaded replacement. Entanglement detection uses the U1's own filament-feed sensing. Timelapse requires the built-in camera${printer.cameraAvailable === false ? ', which is currently unavailable' : ''}.</div>
    </div>
    <div id="printSetupAssessment" class="print-setup-assessment"></div>
    <div class="actions"><button type="button" class="secondary" data-print-setup-close>Cancel</button><button type="button" class="primary" data-print-setup-start>${queueMode ? 'Add to queue' : 'Start print'}</button></div>`;
  panel.classList.remove('hidden');
  panel.dataset.fileName = fileName;
  panel.dataset.mode = mode;
  panel._setup = setup;

  const refreshAssessment = () => {
    const toolMap = {};
    panel.querySelectorAll('[data-tool-map]').forEach((select) => { toolMap[Number(select.dataset.toolMap)] = Number(select.value); });
    const assessment = u1MappingAssessment(printer, setup, toolMap);
    const target = panel.querySelector('#printSetupAssessment');
    const messages = [...assessment.errors.map((text) => `BLOCK: ${text}`), ...assessment.warnings.map((text) => `Warning: ${text}`)];
    target.textContent = messages.join('\n');
    target.classList.toggle('has-errors', assessment.errors.length > 0);
    panel.querySelector('[data-print-setup-start]').disabled = assessment.errors.length > 0;
  };
  panel.querySelectorAll('[data-tool-map]').forEach((input) => input.addEventListener('change', refreshAssessment));
  panel.querySelectorAll('[data-tool-map-option]').forEach((option) => option.addEventListener('click', () => {
    const picker = option.closest('[data-tool-map-picker]');
    const logicalIndex = Number(picker?.dataset.toolMapPicker);
    const input = panel.querySelector(`[data-tool-map="${logicalIndex}"]`);
    const selectedTool = physicalTools.find((tool) => Number(tool.index) === Number(option.dataset.toolMapOption));
    if (!picker || !input || !selectedTool) return;
    input.value = String(selectedTool.index);
    picker.querySelector('[data-tool-map-summary]').innerHTML = physicalToolChoiceMarkup(selectedTool, { summary:true });
    picker.querySelectorAll('[data-tool-map-option]').forEach((item) => item.classList.toggle('selected', item === option));
    picker.open = false;
    input.dispatchEvent(new Event('change', { bubbles:true }));
  }));
  const entangleToggle = panel.querySelector('#printSetupEntangle');
  const entangleSensitivityInput = panel.querySelector('#printSetupEntangleSensitivity');
  if (entangleToggle && entangleSensitivityInput) {
    entangleToggle.addEventListener('change', () => { entangleSensitivityInput.disabled = !entangleToggle.checked; });
  }
  panel.querySelectorAll('[data-print-setup-close]').forEach((button) => button.onclick = () => panel.classList.add('hidden'));
  panel.querySelector('[data-print-setup-start]').onclick = async () => {
    const toolMap = {};
    panel.querySelectorAll('[data-tool-map]').forEach((select) => { toolMap[Number(select.dataset.toolMap)] = Number(select.value); });
    const assessment = u1MappingAssessment(printer, setup, toolMap);
    if (assessment.errors.length) return;
    const preflight = assessment.warnings.length ? `\n\n${assessment.warnings.join('\n')}` : '';
    const leveling = printerDetail.querySelector('#levelBeforePrint')?.checked ?? false;
    const flowCalibration = printerDetail.querySelector('#flowCalibrationBeforePrint')?.checked ?? false;
    const timeLapse = panel.querySelector('#printSetupTimeLapse')?.checked ?? false;
    const autoReplenish = panel.querySelector('#printSetupAutoReplenish')?.checked ?? true;
    const entangleDetect = panel.querySelector('#printSetupEntangle')?.checked ?? false;
    const entangleSensitivityValue = panel.querySelector('#printSetupEntangleSensitivity')?.value || 'medium';
    const verb = queueMode ? 'Add to queue' : 'Start';
    if (!confirm(`${verb} ${fileName} ${queueMode ? `for ${printer.name}` : `on ${printer.name}`}?\n\nBed levelling: ${leveling ? 'yes' : 'no'}\nFlow calibration: ${flowCalibration ? 'yes' : 'no'}\nTimelapse: ${timeLapse ? 'yes' : 'no'}\nAuto filament replenishment: ${autoReplenish ? 'yes' : 'no'}\nEntanglement detection: ${entangleDetect ? `yes (${entangleSensitivityValue})` : 'no'}${preflight}`)) return;
    const options = {
      levelingBeforePrint: leveling,
      flowCalibrationBeforePrint: flowCalibration,
      timeLapseBeforePrint: timeLapse,
      autoReplenishFilament: autoReplenish,
      filamentEntangleDetect: entangleDetect,
      filamentEntangleSensitivity: entangleSensitivityValue,
      toolMap,
      usedLogicalTools: setup.referencedTools || []
    };
    try {
      if (queueMode) await addPrintQueueJob(printer, fileName, options);
      else await command(printer.id, 'print', { fileName, ...options });
      printerDialog.close();
      if (queueMode) openQueueAfterPrinterDetails();
    } catch (error) {
      showPrinterDetailError(error);
    }
  };
  refreshAssessment();
  panel.scrollIntoView({ behavior:'smooth', block:'nearest' });
}

function selectedMaterialPreflightText() {
  const u1s = selectedPrinters().filter((printer) => printer.adapterType === 'snapmaker-u1' && printer.capabilities?.materialStatus);
  if (!u1s.length) return '';
  const rows = u1s.map((printer) => {
    const tools = printer.status?.tools || [];
    const known = tools.filter((tool) => tool.filament?.present !== null);
    const loaded = known.filter((tool) => tool.filament?.present === true).length;
    return `${printer.name}: ${loaded}/${known.length || tools.length || 4} toolheads report filament`;
  });
  return `

U1 material preflight:
${rows.join('\n')}
This is advisory; the selected file may use only some toolheads.`;
}

function showPrinterDetailError(error) {
  const el = printerDetail?.querySelector('#detailError');
  if (!el) return;
  el.textContent = error?.message || String(error || 'Request failed');
  el.classList.remove('hidden');
  el.scrollIntoView({ behavior:'smooth', block:'nearest' });
}

function u1BedLevelStatus(printer) {
  const defaultText = 'U1 bed level runs the stock heated AUTO_BED_MESH_CALIBRATE routine; the printer heats, soaks, probes the bed, and updates its mesh.';
  if (printer?.adapterType !== 'snapmaker-u1') return { active:false, text:defaultText };
  const activity = printer.controllerActivity;
  if (activity?.kind !== 'bed-leveling') return { active:false, text:defaultText };

  const actual = Number(activity.bedActual ?? printer.status?.bed?.actual);
  const target = Number(activity.bedTarget ?? printer.status?.bed?.target);
  const temperature = Number.isFinite(actual) && Number.isFinite(target)
    ? ` · ${actual.toFixed(0)} / ${target.toFixed(0)} °C`
    : '';

  if (activity.phase === 'homing') return { active:true, text:'Bed levelling — homing printer' };
  if (activity.phase === 'heating') return { active:true, text:`Bed levelling — heating bed${temperature}` };
  if (activity.phase === 'stabilising') {
    const remaining = Number(activity.remainingSeconds);
    const countdown = Number.isFinite(remaining) && remaining > 0 ? ` · about ${formatCountdown(remaining)} remaining` : '';
    return { active:true, text:`Bed levelling — stabilising bed${temperature}${countdown}` };
  }
  if (activity.phase === 'probing') return { active:true, text:'Bed levelling — probing bed' };
  return { active:true, text:'Bed levelling — in progress' };
}

function printerActivityStatus(printer) {
  const u1Level = u1BedLevelStatus(printer);
  if (u1Level.active) {
    return {
      active:true,
      kind:'bed-leveling',
      title:'BED LEVELLING',
      text:u1Level.text.replace(/^Bed levelling —\s*/, '')
    };
  }

  const activity = printer?.controllerActivity;
  if (activity?.kind === 'bed-leveling') {
    return {
      active:true,
      kind:'bed-leveling',
      title:'BED LEVELLING',
      text:'in progress'
    };
  }

  if (activity?.kind === 'calibration') {
    return {
      active:true,
      kind:'calibration',
      title:'CALIBRATION',
      text:activity.label ? `${activity.label} in progress` : 'in progress'
    };
  }

  const preheat = printer?.chamberPreheat;
  if (preheat?.active) {
    const chamber = Number(printer?.status?.chamber?.actual);
    const chamberText = Number.isFinite(chamber) ? ` · chamber now ${chamber.toFixed(1)} °C` : '';
    const targetText = preheat.heatSource === 'chamber'
      ? `chamber target ${Number(preheat.chamberTemperature).toFixed(0)} °C`
      : `bed ${Number(preheat.bedTemperature).toFixed(0)} °C`;
    return {
      active:true,
      kind:'chamber-preheat',
      title:'CHAMBER PREHEAT',
      text:`${targetText}${chamberText} · ${formatCountdown(preheatRemainingSeconds(preheat))} remaining`
    };
  }

  return { active:false, kind:null, title:'', text:'' };
}

const PRINTER_DETAIL_TAB_NAMES = Object.freeze(['toolheads','camera','files','temperature','job','management']);

function printerDetailConnectionInfo(printer) {
  const firmware=String(printer.status?.firmwareVersion || '').trim();
  // The controller does not currently infer uptime from lastSeen or connection age.
  // Only display uptime if a future/model-specific adapter supplies it explicitly.
  const reportedUptime=printer.status?.uptimeSeconds;
  const uptimeSeconds=reportedUptime == null || reportedUptime === ''
    ? null : Number(reportedUptime);
  const uptime=uptimeSeconds != null && Number.isFinite(uptimeSeconds) && uptimeSeconds >= 0
    ? formatDuration(uptimeSeconds)
    : 'Not reported';
  const failures=Number(printer.consecutiveFailures || 0);
  return {
    imageKey:dashboardPrinterImageKey(printer),
    firmware:firmware || 'Not reported',
    connection:printer.online ? 'Connected' : 'Offline',
    uptime,
    condition:printer.online ? (failures > 0 ? 'Connection issues' : 'Responding') : 'Offline',
    lastSeen:formatLastSeen(printer.lastSeen)
  };
}

function printerDetailHealthText(printer) {
  const displayState = stateName(printer);
  const rawState = rawStateName(printer);
  return printer.online
    ? `Last response ${formatLastSeen(printer.lastSeen)} · ${printer.latencyMs ?? '—'} ms${rawState.toLowerCase() !== displayState.toLowerCase() ? ` · Printer reports ${rawState}` : ''}`
    : `Offline · last seen ${formatLastSeen(printer.lastSeen)}`;
}


// Tool configurations change in the controller immediately, but PrusaLink
// telemetry is polled asynchronously. During the transition, the cached
// status can still contain the old number of tools. Render the *configured*
// tool count right away, without inventing live readings, and let the next
// telemetry publication fill the new rows in place.
function printerToolheadDisplayTools(printer) {
  const reported = Array.isArray(printer.status?.tools) ? printer.status.tools : [];
  if (printer.adapterType !== 'prusa-core-one-plus' || !reported.length) return reported;
  const configured = Number(printer.limits?.toolCount || printer.configuredToolCount || reported.length);
  if (![1,4,8].includes(configured) || reported.length === configured) return reported;
  const byIndex = new Map(reported.map((tool, position) => [Number(tool.index ?? position), tool]));
  return Array.from({ length:configured }, (_, index) =>
    byIndex.get(index) || { index, name:`T${index}`, active:false, filament:{ present:null } });
}

function printerToolheadControlState(printer) {
  const capabilities=printer.capabilities || {};
  const tools=printerToolheadDisplayTools(printer);
  const nozzleOptions=printerNozzleDiameterOptions(printer);
  const colors=FILAMENT_COLOR_FAMILIES;
  const filamentHelp='Used by the controller for queue compatibility and dashboard colour.';
  const result=[];
  for(const [position,tool] of tools.entries()){
    const filament=tool.filament || {};
    const family=(filament.colorFamilySource==='manual'
      ? filament.colorFamily : filament.reportedColorFamily||filament.colorFamily)||'';
    if(printer.adapterType==='snapmaker-u1'
      &&capabilities.filamentTypeControl&&capabilities.filamentColorControl){
      const editState=u1FilamentConfigEditState(printer,tool);
      result.push({
        mode:'u1-filament',toolIndex:Number(tool.index),
        values:{material:String(filament.material||'').trim().toUpperCase(),
          colorFamily:filamentColorFamilyOption(filament.colorFamily)?.value||''},
        colors,enabled:editState.enabled,
        help:multiToolFilamentHelpText(editState.message)
      });
    }
    if(printer.adapterType==='flashforge-creator5'
      &&capabilities.filamentTypeControl&&capabilities.filamentColorControl){
      const palette=creator5FilamentColorOptions(printer);
      const actual=normalizeColor(filament.color);
      result.push({
        mode:'creator5-filament',toolIndex:Number(tool.index),
        values:{material:String(filament.material||'').trim(),
          color:palette.some((item)=>item.hex===actual)?actual||'':''},
        colors:palette.map((item)=>({value:item.hex,label:item.name,representative:item.hex})),
        materials:creator5FilamentMaterialOptions(printer),
        enabled:String(printer.status?.status||'').toLowerCase()==='idle',
        help:multiToolFilamentHelpText('Changes are written to the printer and verified.')
      });
    }
    if(printer.adapterType==='bambu-lab' && ['P1P','P1S','X1C','A1','A1 MINI'].includes(String(printer.model||'').toUpperCase())
      && capabilities.filamentTypeControl && capabilities.filamentColorControl && position===0){
      const source=(printer.status?.materialSources||[]).find((item)=>item.kind==='external')||{};
      const editState=bambuExternalFilamentEditState(printer);
      result.push({
        mode:'bambu-filament',toolIndex:0,
        values:{material:String(source.material||'').trim().toUpperCase(),
          color:normalizeColor(source.color)||''},
        colors:bambuExternalFilamentPalette(source),
        materials:BAMBU_EXTERNAL_FILAMENT_TYPES,
        enabled:editState.enabled,help:editState.message
      });
    }
    if(printer.manufacturer==='Prusa' && capabilities.toolMaterialDesignation){
      result.push({
        mode:'prusa-filament',toolIndex:Number(tool.index),
        values:{
          material:String(filament.materialSource==='manual'?filament.material||'':
            filament.reportedMaterial||filament.material||''),
          colorFamily:filamentColorFamilyOption(family)?.value||''
        },colors,enabled:true,
        help:filamentHelp+' Set filament saves type and colour in the controller, not on the Prusa printer.'
      });
    }
    if(capabilities.toolNozzleDesignation && tools.length>1){
      const diameter=Number(tool.nozzleDiameter);
      const valid=nozzleOptions.some((size)=>Math.abs(size-diameter)<0.0001);
      const reported=Number(tool.reportedNozzleDiameter);
      const details=printer.adapterType==='flashforge-creator5'
        ? 'Creator 5 firmware does not reliably report the installed nozzle size, so assign the fitted nozzle size in the controller.'
        : Number.isFinite(reported)&&reported>0
          ? `Assign saves a controller override of the ${nozzleDiameterText(reported)} value reported by PrusaLink.`
          : 'Assign saves the fitted nozzle size in the controller when PrusaLink does not report it.';
      result.push({
        mode:'tool-nozzle',toolIndex:Number(tool.index),
        values:{nozzleDiameter:valid?String(diameter):''},
        nozzles:nozzleOptions,enabled:true,
        canClear:!['prusa-core-one-plus','flashforge-creator5'].includes(printer.adapterType),
        help:multiToolNozzleHelpText(details)
      });
    } else if(position===0 && capabilities.nozzleDesignation){
      const designated=Number(tool.nozzleDiameterSource==='manual'?tool.nozzleDiameter:printer.nozzleDiameterDesignation);
      const reported=Number(tool.reportedNozzleDiameter);
      const selected=[designated,reported].find((size)=>nozzleOptions.some((option)=>Math.abs(option-size)<0.0001));
      result.push({
        mode:'controller-nozzle',toolIndex:Number(tool.index),
        values:{nozzleDiameter:selected?String(selected):''},
        nozzles:nozzleOptions,enabled:true,
        canClear:!['prusa-core-one-plus','flashforge-ad5m'].includes(printer.adapterType),
        help:'Stored by Print Farm Controller for automatic queue compatibility.'
      });
    }
  }
  if(printer.adapterType==='bambu-lab' && ['P1P','P1S','X1C','A1','A1 MINI'].includes(String(printer.model||'').toUpperCase())
    && capabilities.filamentTypeControl && capabilities.filamentColorControl){
    for(const source of printer.status?.materialSources||[]){
      if(source.kind!=='ams')continue;
      const editState=bambuAmsFilamentEditState(printer,source);
      result.push({
        mode:'bambu-ams-filament',toolIndex:Number(source.protocolIndex),
        values:{material:String(source.material||'').trim().toUpperCase(),color:normalizeColor(source.color)||''},
        materials:BAMBU_EXTERNAL_FILAMENT_TYPES,colors:bambuExternalFilamentPalette(source),
        enabled:editState.enabled,help:editState.message
      });
    }
  }
  if(capabilities.materialDesignation){
    const filament=tools[0]?.filament||{};
    const material=filament.materialSource==='manual'?filament.material:printer.materialDesignation;
    const family=filament.colorFamilySource==='manual'?filament.colorFamily:printer.materialColorFamilyDesignation;
    result.push({
      mode:'controller-filament',toolIndex:Number(tools[0]?.index??0),
      values:{material:String(material||''),colorFamily:filamentColorFamilyOption(family)?.value||''},
      colors,enabled:true,
      help:'The colour family is used for automatic queue compatibility. Exact shade selection is not required.'
    });
  }
  return result;
}

function printerDetailChromeState(printer, { loading = false } = {}) {
  const state = stateName(printer);
  const rawState = rawStateName(printer);
  const maintenanceText = maintenanceStatusText(printer);
  return {
    id:String(printer.id || ''),
    name:String(printer.name || ''),
    model:String(printerModelLabel(printer) || printer.model || ''),
    host:String(printer.host || ''),
    ...printerDetailConnectionInfo(printer),
    state,
    stateClass:String(state || '').toLowerCase(),
    badgeTitle:String(rawState || '').toLowerCase() !== String(state || '').toLowerCase() ? `Printer reports ${rawState}` : '',
    health:loading ? `Loading printer details from ${printer.name}…` : printerDetailHealthText(printer),
    activeTab:printerDetailTabByPrinter.get(printer.id) || 'toolheads',
    maintenance:{
      state:printerMaintenanceState(printer),
      actionText:`Open maintenance for ${printer.name}. ${maintenanceText}`
    },
    activity:printerActivityStatus(printer),
    canManage:printer.licenseActive !== false,
    toolheadControls:printerToolheadControlState(printer)
  };
}

function publishPrinterDetailState(printer, options = {}) {
  if (!window.__PFC_PREACT_DETAIL__ || !printer) return;
  const detail = printerDetailChromeState(printer, options);
  window.__PFC_PRINTER_DETAIL_STATE__ = detail;
  window.dispatchEvent(new CustomEvent('pfc:printer-detail-state', { detail }));
}

function printerDetailHeaderMarkup(printer) {
  if (window.__PFC_PREACT_DETAIL__) return '<div data-preact-detail-header></div>';
  const info=printerDetailConnectionInfo(printer);
  const model=printerModelLabel(printer) || printer.model || 'Unknown model';
  const image=info.imageKey
    ? `<img class="printer-detail-model-image" src="/assets/printers/${escapeHtml(info.imageKey)}.webp" alt="${escapeHtml(model)}" draggable="false">`
    : `<span class="printer-detail-model-fallback" aria-hidden="true">3D<br>PRINTER</span>`;
  const fact=(key,label,value,selector='')=>`<div class="printer-detail-fact" data-detail-fact="${key}">
    <span class="printer-detail-fact-copy"><span class="printer-detail-fact-label">${label}</span><strong class="printer-detail-fact-value ${selector}">${escapeHtml(value)}</strong></span>
  </div>`;
  return `<div class="dialog-head printer-detail-rich-head">
    <div class="printer-detail-head-layout">
      <div class="printer-detail-thumbnail">${image}</div>
      <div class="printer-detail-head-main">
        <div class="eyebrow">PRINTER DETAILS</div>
        <div class="printer-detail-title-row">
          <h2 data-detail-name>${escapeHtml(printer.name)}</h2>
          <span class="printer-detail-state" data-detail-state>${escapeHtml(stateName(printer))}</span>
          ${maintenanceIconMarkup(printer, 'maintenance-status-icon-detail', true)}
        </div>
        <div class="printer-detail-context printer-detail-facts" aria-label="Printer information">
          ${fact('model','Model',model,'printer-detail-model')}
          ${fact('connection','Connection',info.connection,'printer-detail-connection')}
          ${fact('host','Host / IP',printer.host || '—','printer-detail-host')}
          ${fact('uptime','Uptime',info.uptime,'printer-detail-uptime')}
          ${fact('firmware','Firmware',info.firmware,'printer-detail-firmware')}
          ${fact('health','Connection health',info.condition,'printer-detail-condition')}
        </div>
        <div class="detail-health" data-detail-health>${escapeHtml(printerDetailHealthText(printer))}</div>
      </div>
    </div>
    <button type="button" class="icon printer-detail-close" data-detail-close aria-label="Close printer details" title="Close printer details">×</button>
  </div>`;
}

function printerDetailActivityMarkup(printer) {
  if (window.__PFC_PREACT_DETAIL__) return '<div data-preact-detail-activity></div>';
  const activity = printerActivityStatus(printer);
  return `<div class="detail-activity-banner${activity.active ? '' : ' hidden'}" data-detail-activity-banner><strong data-detail-activity-title>${escapeHtml(activity.title || 'PRINTER ACTIVITY')}</strong><span data-detail-activity-summary>${escapeHtml(activity.text || '')}</span></div>`;
}

function printerDetailTabsMarkup() {
  if (window.__PFC_PREACT_DETAIL__) return '<div data-preact-detail-tabs></div>';
  return `<div class="printer-detail-tabs maintenance-view-selector" data-pfc-tabs role="tablist" aria-label="Printer details">
    <button type="button" class="maintenance-view-button" role="tab" data-detail-tab="toolheads" data-pfc-icon="sliders" aria-controls="detailTabToolheads" id="printer-detail-tab-toolheads">Toolheads</button>
    <button type="button" class="maintenance-view-button" role="tab" data-detail-tab="camera" data-pfc-icon="camera" aria-controls="detailTabCamera" id="printer-detail-tab-camera">Camera</button>
    <button type="button" class="maintenance-view-button" role="tab" data-detail-tab="files" data-pfc-icon="files" aria-controls="detailTabFiles" id="printer-detail-tab-files">Files</button>
    <button type="button" class="maintenance-view-button" role="tab" data-detail-tab="temperature" data-pfc-icon="thermometer" aria-controls="detailTabTemperature" id="printer-detail-tab-temperature" aria-label="Temperature, Preheat &amp; Fans">Temperature</button>
    <button type="button" class="maintenance-view-button" role="tab" data-detail-tab="job" data-pfc-icon="clock" aria-controls="detailTabJob" id="printer-detail-tab-job">Current Job</button>
    <button type="button" class="maintenance-view-button" role="tab" data-detail-tab="management" data-pfc-icon="wrench" aria-controls="detailTabManagement" id="printer-detail-tab-management" aria-label="Maintenance &amp; Management">Management</button>
  </div>`;
}

function activatePrinterDetailTab(name, { focus = false } = {}) {
  if (!currentPrinterId) return;
  const selectedName = PRINTER_DETAIL_TAB_NAMES.includes(name) ? name : 'toolheads';
  printerDetailTabByPrinter.set(currentPrinterId, selectedName);

  const detailTabs = Array.from(printerDetail.querySelectorAll('[data-detail-tab]'));
  const detailPanels = Array.from(printerDetail.querySelectorAll('[data-detail-panel]'));
  for (const tab of detailTabs) {
    const active = tab.dataset.detailTab === selectedName;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', active ? 'true' : 'false');
    tab.tabIndex = active ? 0 : -1;
  }
  for (const panel of detailPanels) {
    const active = panel.dataset.detailPanel === selectedName;
    panel.hidden = !active;
    panel.classList.toggle('active', active);
  }

  const printer = fleet.find((item) => item.id === currentPrinterId);
  if (printer) publishPrinterDetailState(printer);
  if (focus) printerDetail.querySelector(`[data-detail-tab="${CSS.escape(selectedName)}"]`)?.focus();
}

function applyLicenseReadOnly(printer) {
  if (!printerDetail || printer?.licenseActive !== false) return;
  const safeSelectors = [
    '[data-detail-close]',
    '[data-remove]',
    '[data-job="pause"]',
    '[data-job="resume"]',
    '[data-job="cancel"]',
    '[data-preheat-stop]',
    '[data-camera-open]'
  ];
  for (const button of printerDetail.querySelectorAll('button')) {
    if (safeSelectors.some((selector) => button.matches(selector))) continue;
    button.disabled = true;
    button.title = 'Inactive — no licence slot selected';
  }
}

function updateOpenPrinterTelemetry() {
  if (!currentPrinterId || !printerDialog.open) return;
  const printer = fleet.find((p) => p.id === currentPrinterId);
  if (!printer) return;
  const s = printer.status;
  publishPrinterDetailState(printer);
  const set = (selector, text) => {
    const el = printerDetail.querySelector(selector);
    if (el) el.textContent = text;
  };
  const displayState = stateName(printer);
  const rawState = rawStateName(printer);
  set('[data-detail-state]', displayState);
  const headerInfo=printerDetailConnectionInfo(printer);
  set('.printer-detail-connection',headerInfo.connection);
  set('.printer-detail-uptime',headerInfo.uptime);
  set('.printer-detail-firmware',headerInfo.firmware);
  set('.printer-detail-condition',headerInfo.condition);
  updateMaintenanceIcon(printerDetail, printer);
  set('[data-maintenance-tracking-summary]', maintenanceStatusText(printer));
  set(
    '[data-detail-health]',
    printer.online
      ? `Last response ${formatLastSeen(printer.lastSeen)} · ${printer.latencyMs ?? '—'} ms${rawState.toLowerCase() !== displayState.toLowerCase() ? ` · Printer reports ${rawState}` : ''}`
      : `Offline · last seen ${formatLastSeen(printer.lastSeen)}`
  );
  set('[data-detail-file]', s?.fileName || 'No active job');
  set('[data-detail-progress]', `${Math.round(s?.progress || 0)}%`);
  set('[data-detail-layer]', s && s.totalLayers ? `${s.currentLayer} / ${s.totalLayers}` : '—');
  set('[data-detail-remaining]', formatDuration(s?.remainingSeconds));
  set('[data-nozzle-now]', s ? `${s.nozzle.actual.toFixed(0)} °C now` : '—');
  set('[data-bed-now]', s ? `${s.bed.actual.toFixed(0)} °C now` : '—');
  if (printer.adapterType === 'snapmaker-u1' && printer.capabilities?.bedLeveling) {
    const levelStatus = u1BedLevelStatus(printer);
    const levelStatusEl = printerDetail.querySelector('[data-bed-level-status]');
    if (levelStatusEl) {
      levelStatusEl.textContent = levelStatus.text;
      levelStatusEl.classList.toggle('active', levelStatus.active);
    }
    const levelButton = printerDetail.querySelector('[data-level]');
    if (levelButton) levelButton.disabled = !printer.online || levelStatus.active;
  }

  const activityStatus = printerActivityStatus(printer);
  const topActivityBanner = printerDetail.querySelector('[data-detail-activity-banner]');
  if (topActivityBanner) {
    topActivityBanner.classList.toggle('hidden', !activityStatus.active);
    const title = topActivityBanner.querySelector('[data-detail-activity-title]');
    const summary = topActivityBanner.querySelector('[data-detail-activity-summary]');
    if (title) title.textContent = activityStatus.title;
    if (summary) summary.textContent = activityStatus.text;
  }
  for (const tool of s?.tools || []) set(`[data-tool-now="${tool.index}"]`, `${Number(tool.actual || 0).toFixed(0)} °C now${tool.active ? ' · active' : ''}`);
  if (printer.capabilities?.materialStatus && Array.isArray(s?.tools)) {
    const materialSummary = printerDetail.querySelector('[data-material-summary]');
    if (materialSummary) {
      materialSummary.textContent = materialSummaryText(s.tools);
    }
    for (const tool of s.tools) {
      const filament = tool.filament || {};
      const row = printerDetail.querySelector(`[data-material-tool="${tool.index}"]`);
      if (!row) continue;
      set(`[data-material-name="${tool.index}"]`, filamentMaterialName(filament));
      set(`[data-material-presence="${tool.index}"]`, filamentPresenceText(filament));
      set(`[data-tool-nozzle="${tool.index}"]`, `${nozzleDiameterText(tool.nozzleDiameter)}${tool.nozzleVolumeType ? ` · ${tool.nozzleVolumeType}` : ''}`);
      set(`[data-tool-offset="${tool.index}"]`, toolOffsetText(tool.offset));
      set(`[data-material-meta="${tool.index}"]`, filamentMetaText(filament));
      const colorDisplay = filamentColorDisplayText(filament);
      set(`[data-material-rgb="${tool.index}"]`, colorDisplay || '');
      const rgbLine = row.querySelector(`[data-material-rgb="${tool.index}"]`);
      rgbLine?.classList.toggle('hidden', !colorDisplay);
      const u1ConfigState = u1FilamentConfigEditState(printer, tool);
      const u1ConfigControl = row.querySelector(`[data-u1-filament-config-control="${tool.index}"]`);
      const u1EditPending = u1ConfigControl?.dataset.u1FilamentDirty === '1';
      const u1TypeInput = row.querySelector(`[data-u1-filament-type-input="${tool.index}"]`);
      const u1ColorFamilyInput = row.querySelector(`[data-u1-filament-color-family-input="${tool.index}"]`);
      const u1ConfigSave = row.querySelector(`[data-u1-filament-config-save="${tool.index}"]`);
      const u1ConfigHelp = row.querySelector(`[data-u1-filament-config-help="${tool.index}"]`);
      if (u1TypeInput) {
        const reportedMaterial = String(filament.material || '').trim().toUpperCase();
        if (!u1EditPending && document.activeElement !== u1TypeInput) {
          setFilamentTypeSelectValue(u1TypeInput, reportedMaterial);
        }
        u1TypeInput.disabled = !u1ConfigState.enabled;
      }
      if (u1ColorFamilyInput) {
        const reportedFamily = filamentColorFamilyOption(filament.colorFamily)?.value || '';
        const dropdown = u1ColorFamilyInput.closest('[data-color-family-dropdown]');
        if (!u1EditPending && !dropdown?.open) setColorFamilyDropdownValue(u1ColorFamilyInput, reportedFamily);
        u1ColorFamilyInput.disabled = !u1ConfigState.enabled;
        if (dropdown) {
          dropdown.classList.toggle('disabled', !u1ConfigState.enabled);
          dropdown.dataset.disabled = u1ConfigState.enabled ? '0' : '1';
        }
      }
      if (u1ConfigSave) u1ConfigSave.disabled = !u1ConfigState.enabled;
      if (u1ConfigHelp) u1ConfigHelp.textContent = multiToolFilamentHelpText(u1ConfigState.message);
      row.classList.toggle('filament-missing', filament.present === false);
      row.classList.toggle('filament-loaded', filament.present === true);
      const swatch = row.querySelector('[data-material-swatch]');
      if (swatch) {
        const color = materialSwatchColor(filament);
        swatch.style.background = color || '';
        swatch.classList.toggle('unknown', !color);
        swatch.title = filamentColorDisplayText(filament) || 'Colour unknown';
      }
    }
    for (const source of s.materialSources || []) {
      const row = printerDetail.querySelector(`[data-ams-source="${source.protocolIndex}"]`);
      if (!row) continue;
      const color = normalizeColor(source.color);
      const family = filamentColorFamilyOption(filamentSourceFamily(source));
      const active = row.querySelector('[data-ams-active]');
      const state = row.querySelector('[data-ams-state]');
      const swatch = row.querySelector('[data-ams-swatch]');
      if (active) active.textContent = source.active ? 'Active' : '';
      if (state) state.textContent = source.present === false
        ? 'Empty'
        : `${source.material || 'Unknown material'}${family ? ` · ${filamentColorFamilyLabel(family)}` : color ? ` · ${color}` : ''}`;
      if (swatch) {
        const swatchColor = color || family?.representative || null;
        swatch.classList.toggle('unknown', !swatchColor);
        swatch.style.background = swatchColor || '';
      }
      row.classList.toggle('active', source.active === true);
      row.classList.toggle('empty', source.present === false);
      const control=row.querySelector('[data-bambu-ams-control]');
      if(control){
        const edit=bambuAmsFilamentEditState(printer,source);
        const type=control.querySelector('[data-bambu-ams-material]');
        const familyInput=control.querySelector('[data-bambu-ams-colour]');
        const dropdown=familyInput?.closest('[data-color-family-dropdown]');
        if(control.dataset.dirty!=='1' && !dropdown?.open){
          if(type)setFilamentTypeSelectValue(type,String(source.material||'').toUpperCase());
          if(familyInput)setColorFamilyDropdownValue(familyInput,
            filamentColorFamilyOption(source.colorFamily)?.value||'');
        }
        if(type)type.disabled=!edit.enabled;
        if(familyInput)familyInput.disabled=!edit.enabled;
        if(dropdown)dropdown.classList.toggle('disabled',!edit.enabled);
        const button=control.querySelector('[data-bambu-ams-save]');
        if(button)button.disabled=!edit.enabled;
        const help=control.querySelector('[data-bambu-ams-help]');
        if(help)help.textContent=edit.message;
      }
    }
  }
  if (s?.chamber?.actual != null && Number.isFinite(Number(s.chamber.actual))) set('[data-chamber-now]', `${Number(s.chamber.actual).toFixed(1)} °C`);
  if (s?.chamberFan != null) set('[data-chamber-fan-now]', `${Math.round(Number(s.chamberFan) || 0)}% now`);
  if (s?.filtration) {
    set('[data-filtration-now]', s.filtration.available === false
      ? 'Purifier hardware not detected'
      : `Internal ${Math.round(Number(s.filtration.internal) || 0)}% · Exhaust ${Math.round(Number(s.filtration.external) || 0)}%${s.filtration.internalRpm != null ? ` · ${Math.round(Number(s.filtration.internalRpm))} RPM` : ''}`);
    set('[data-internal-filter-now]', `${Math.round(Number(s.filtration.internal) || 0)}% now`);
    set('[data-external-filter-now]', `${Math.round(Number(s.filtration.external) || 0)}% now`);
    printerDetail.querySelectorAll('[data-filter], [data-set-filtration]').forEach((button) => {
      button.disabled = !printer.capabilities?.filtration || s.filtration.available === false;
    });
    for (const input of printerDetail.querySelectorAll('#internalFilterInput, #externalFilterInput')) {
      input.disabled = !printer.capabilities?.filtration || s.filtration.available === false;
    }
  }
  if (printer.capabilities?.toolheadOffsetCalibration) {
    const calibration = s?.toolOffsetCalibration || {};
    set('[data-tool-calibration-state]', toolCalibrationStateText(calibration));
    for (const tool of calibration.tools || []) {
      set(`[data-calibration-result="${tool.index}"]`, calibrationResultText(tool.result));
      set(`[data-calibration-clean="${tool.index}"]`, calibrationCleanText(tool, calibration));
    }
    const busyPrinting = s && String(s.status || '').toLowerCase() !== 'idle';
    const activeClean = calibrationCleaningToolIndex(calibration);
    const calibrationState = String(calibration.state || 'idle').trim().toLowerCase();
    const calibrationStarted = calibrationState !== '' && calibrationState !== 'idle';
    const calibrationTools = Array.isArray(calibration.tools) ? calibration.tools : [];
    const allCleaned = calibrationTools.length >= 4 && calibrationTools.every((tool) => tool.nozzleClean === true);
    const allProbed = calibrationTools.length >= 4 && calibrationTools.every((tool) => Array.isArray(tool.result) && tool.result.length >= 3);
    const actionInFlight = toolOffsetActionLocks.get(printer.id) || null;
    printerDetail.querySelectorAll('[data-tool-offset-action]').forEach((button) => {
      const action = button.dataset.toolOffsetAction;
      let stageDisabled = false;
      if (action === 'start') stageDisabled = calibrationStarted;
      else if (action === 'advance-cleaning') stageDisabled = Number(button.dataset.toolIndex) !== activeClean;
      else if (action === 'check-plate') stageDisabled = !calibrationStarted || !allCleaned || activeClean !== null || calibration.bedPlateCheck === true;
      else if (action === 'save') stageDisabled = !calibrationStarted || !allProbed;
      else if (action === 'exit') stageDisabled = !calibrationStarted;
      // While any stock U1 calibration command is still running, lock the whole
      // workflow. This necessarily disables the active step and every preceding
      // step, while also preventing a later step from overlapping it.
      button.disabled = !printer.online || busyPrinting || stageDisabled || Boolean(actionInFlight);
    });
  }
  set('[data-camera-health]', printer.cameraHealth?.state || 'idle');
  const preheat = printer.chamberPreheat;
  const preheatStatus = printerDetail.querySelector('[data-preheat-status]');
  const preheatStart = printerDetail.querySelector('[data-preheat-start]');
  const preheatStop = printerDetail.querySelector('[data-preheat-stop]');
  const preheatTemperature = printerDetail.querySelector('#preheatTemperatureInput');
  const preheatDuration = printerDetail.querySelector('#preheatDurationInput');
  if (preheatStatus) {
    const chamberText = preheat?.active && s?.chamber?.actual != null && Number.isFinite(Number(s.chamber.actual))
      ? ` · chamber now ${Number(s.chamber.actual).toFixed(1)} °C`
      : '';
    const targetText = preheat?.heatSource === 'chamber'
      ? `chamber target ${Number(preheat.chamberTemperature).toFixed(0)} °C`
      : `bed ${Number(preheat?.bedTemperature).toFixed(0)} °C`;
    preheatStatus.textContent = preheat?.active
      ? `Active · ${targetText}${chamberText} · ${formatCountdown(preheatRemainingSeconds(preheat))} remaining · ${preheat.reassertions || 0} reassertion${Number(preheat.reassertions || 0) === 1 ? '' : 's'}`
      : 'Not active';
    preheatStatus.classList.toggle('active', Boolean(preheat?.active));
  }
  if (preheatStart) preheatStart.disabled = !printer.capabilities?.chamberPreheat || !printer.online || Boolean(preheat?.active);
  if (preheatStop) preheatStop.disabled = !preheat?.active;
  if (preheatTemperature) preheatTemperature.disabled = !printer.capabilities?.chamberPreheat || Boolean(preheat?.active);
  if (preheatDuration) preheatDuration.disabled = !printer.capabilities?.chamberPreheat || Boolean(preheat?.active);
  const bar = printerDetail.querySelector('[data-detail-progress-bar]');
  if (bar) bar.style.width = `${Math.round(s?.progress || 0)}%`;
  const err = printerDetail.querySelector('#detailConnectionError');
  if (err) {
    err.textContent = printer.online ? '' : (printer.error || 'Printer is offline');
    err.classList.toggle('hidden', printer.online);
  }
  applyLicenseReadOnly(printer);
}

async function openPrinter(id) {
  const printer = fleet.find((p) => p.id === id);
  if (!printer) return;
  const requestId = ++printerOpenRequestId;
  const showLoadingState = !printerDialog.open || currentPrinterId !== id;
  currentPrinterId = id;

  if (showLoadingState) {
    printerDetail.innerHTML = `<div class="detail-shell">
      ${printerDetailHeaderMarkup(printer)}
      <div class="panel">
        <h3>Loading printer details…</h3>
        <div class="subtle">Reading files and controls from ${escapeHtml(printer.name)}.</div>
      </div>
    </div>`;
    if (!window.__PFC_PREACT_DETAIL__) {
      printerDetail.querySelector('[data-detail-close]').onclick = () => printerDialog.close();
    }
    if (!printerDialog.open) printerDialog.showModal();
    publishPrinterDetailState(printer, { loading:true });
  }

  const capabilities = printer.capabilities || {};
  const limits = printer.limits || {};
  const maxNozzleC = Number(limits.nozzleTemperature?.max ?? 265);
  const maxBedC = Number(limits.bedTemperature?.max ?? 110);
  const nativeChamberPreheat = Boolean(capabilities.chamberTemperatureControl && limits.chamberPreheatChamberTemperature);
  const preheatMinC = Number(nativeChamberPreheat
    ? limits.chamberPreheatChamberTemperature?.min ?? 30
    : limits.chamberPreheatBedTemperature?.min ?? 30);
  const preheatMaxC = Number(nativeChamberPreheat
    ? limits.chamberPreheatChamberTemperature?.max ?? limits.chamberTemperature?.max ?? 65
    : limits.chamberPreheatBedTemperature?.max ?? maxBedC);
  const preheatMaxMinutes = Number(limits.chamberPreheatMinutes?.max ?? 120);
  const disabled = (supported) => supported ? '' : ' disabled';
  let fileResult = { files: [], complete: true, source: 'tcp-m661', warning: null };
  let fileLoadError = null;
  if (printer.online && capabilities.localFiles) {
    try {
      fileResult = await api(`/api/printers/${id}/files`);
      fileResult.files = [...(fileResult.files || [])];
    } catch (error) {
      fileLoadError = error.message;
    }
  }

  // A slow file listing must never make the Open printer button appear dead,
  // and an older request must not overwrite a newer dialog after close/reopen.
  if (requestId !== printerOpenRequestId || currentPrinterId !== id || !printerDialog.open) return;

  const files = fileResult.files || [];
  const fileListMarkup = files.length
    ? files.map((file) => `<div class="file" data-file-entry><span class="file-name">${escapeHtml(file)}</span><div class="file-actions"><button class="secondary" data-queue-file="${escapeHtml(file)}">Queue</button><button class="primary" data-print-file="${escapeHtml(file)}">Print</button>${capabilities.fileDelete ? `<button class="danger" data-delete-printer-file="${escapeHtml(file)}">Delete</button>` : ''}</div></div>`).join('')
    : `<div class="subtle">${!capabilities.localFiles ? 'File browsing is not supported by this printer.' : printer.online ? (fileLoadError ? 'Files unavailable.' : 'No printable files returned by printer.') : 'Files unavailable while printer is offline.'}</div>`;
  const fileWarningMarkup = fileResult.warning ? `<div class="file-warning">${escapeHtml(fileResult.warning)}</div>` : '';
  const orderLabel = fileResult.ordering === 'last-printed-first' ? 'recent first' : '';
  const fileSourceLabel = files.length ? `${files.length} file${files.length === 1 ? '' : 's'} · ${fileResult.complete ? 'full storage' : 'recent only'}${orderLabel ? ` · ${orderLabel}` : ''}` : '';
  const uploadExtensions = Array.isArray(printer.uploadExtensions) && printer.uploadExtensions.length
    ? printer.uploadExtensions.map((value) => String(value || '').trim().toLowerCase()).filter(Boolean)
    : ['.gcode', '.gx', '.3mf'];
  const uploadAccept = uploadExtensions.join(',');
  const fileUploadMarkup = capabilities.fileUpload && capabilities.localFiles
    ? `<div class="printer-file-upload"><input class="hidden" type="file" data-printer-file-upload-input accept="${escapeHtml(uploadAccept)}"><button type="button" class="secondary" data-printer-file-upload${printer.online ? '' : ' disabled'}>Upload file</button><span class="subtle" data-printer-file-upload-status>${printer.online ? `Supported: ${escapeHtml(uploadExtensions.join(', '))}` : 'Upload unavailable while printer is offline.'}</span></div>`
    : '';
  const s = printer.status;
  const toolTemperatureMarkup = capabilities.toolTemperatures && Array.isArray(s?.tools) && s.tools.length
    ? s.tools.map((tool) => `<div class="control-row tool-temperature-row"><label>${escapeHtml(tool.name || `T${tool.index}`)} target<input data-tool-temp-input="${tool.index}" type="number" min="0" max="${maxNozzleC}" value="${Number(tool.target || 0)}" /></label><span class="subtle" data-tool-now="${tool.index}">${Number(tool.actual || 0).toFixed(0)} °C now${tool.active ? ' · active' : ''}</span><button class="secondary" data-set-tool-temp="${tool.index}">Set</button></div>`).join('')
    : `<div class="control-row"><label>Nozzle target<input id="nozzleInput" type="number" min="0" max="${maxNozzleC}" value="${s?.nozzle.target || 0}"${disabled(capabilities.nozzleTemperature)} /></label><span class="subtle" data-nozzle-now>${s?.nozzle.actual?.toFixed(0) || '—'} °C now</span><button class="secondary" data-set-temp="nozzle"${disabled(capabilities.nozzleTemperature)}>Set</button></div>`;
  const chamberTemperatureMarkup = capabilities.chamberTemperatureSensor && s?.chamber?.actual != null && Number.isFinite(Number(s.chamber.actual))
    ? capabilities.chamberTemperatureControl
      ? `<div class="control-row"><label>Chamber target<input id="chamberInput" type="number" min="${Number(limits.chamberTemperature?.min ?? 0)}" max="${Number(limits.chamberTemperature?.max ?? 65)}" value="${Number(s?.chamber?.target || 0)}" /></label><span class="subtle" data-chamber-now>${Number(s.chamber.actual).toFixed(1)} °C now</span><button class="secondary" data-set-temp="chamber">Set</button></div>`
      : `<div class="sensor-readout"><span>Chamber / cavity</span><b data-chamber-now>${Number(s.chamber.actual).toFixed(1)} °C</b></div>`
    : '';
  const configuredToolCount = Number(limits.toolCount || (Array.isArray(s?.tools) ? s.tools.length : 0));
  // Single-tool AD5M/Pro and CORE One+ use the same full-width table
  // layout as multi-toolhead printers. Filament and nozzle controls must
  // share the T0 row in Preact and the no-bundle fallback.
  const ad5mToolheadTable = printer.adapterType === 'flashforge-ad5m'
    && capabilities.materialStatus
    && (capabilities.materialDesignation || capabilities.nozzleDesignation);
  const coreOneSingleToolheadTable = printer.adapterType === 'prusa-core-one-plus'
    && configuredToolCount === 1
    && capabilities.toolMaterialDesignation
    && capabilities.nozzleDesignation;
  const wideToolheadLayout = Boolean(capabilities.materialStatus
    && (configuredToolCount > 1 || ad5mToolheadTable || coreOneSingleToolheadTable));
  const manualNozzleColumn = Boolean(wideToolheadLayout && (capabilities.toolNozzleDesignation || capabilities.nozzleDesignation));
  const showConfigurationColumn = true;
  const materialStatusMarkup = capabilities.materialStatus ? (() => {
    const tools = printerToolheadDisplayTools(printer);
    if (!tools.length) return `<div class="panel material-panel${wideToolheadLayout ? ' material-panel-wide' : ''}"><h3>Toolhead status</h3><div class="subtle">Material status is unavailable while the printer is offline.</div>${flashForgeMaterialDesignationMarkup(printer)}${flashForgeNozzleDesignationMarkup(printer)}</div>`;
    const materialHelp = printer.adapterType === 'flashforge-ad5m'
      ? "Filament type uses the controller's manual designation when set, otherwise the value reported by the FlashForge 5M local /detail API. Installed nozzle size uses the controller nozzle designation when set because the 5M API does not reliably expose it. The 5M API also does not expose U1-style filament colour/RFID metadata or a reliable live filament-presence value."
      : printer.adapterType === 'flashforge-creator5'
        ? 'Creator 5 material type, colour and filament-presence state come from the four material-station/toolhead slots reported by the local /detail API. Filament configuration writes the selected Creator 5 palette values back to the corresponding printer slot and verifies them by reading /detail again. Set the fitted nozzle independently for T0-T3 using the Nozzle column.'
      : printer.adapterType === 'bambu-lab'
        ? 'Material and colour come from the active external-spool or AMS/AMS Lite tray metadata reported by the Bambu LAN interface. P1P/P1S/X1C/A1/A1 Mini external-spool filament can be set while idle; non-RFID AMS slots can be configured here only when the printer reports manually editable status. RFID and unknown-tag slots are read-only. Bambu support remains experimental.'
      : printer.manufacturer === 'Prusa'
        ? `${printer.model || 'Prusa printer'} is configured for ${Number(limits.toolCount || tools.length || 1)} tool${Number(limits.toolCount || tools.length || 1) === 1 ? '' : 's'}.${capabilities.fixedToolMapping ? ' This configuration uses fixed sliced tool indices; the controller does not silently remap a sliced tool to another physical tool.' : ''} Per-tool material/nozzle data is used when PrusaLink reports it; unknown values require review before unattended multi-tool scheduling.`
        : 'Filament presence comes from each U1 motion sensor. Third-party filament type and colour can be written to the idle printer and are verified by reading the effective per-tool configuration back. Official Snapmaker RFID filament remains locked. Nozzle size and XYZ offset come directly from each physical U1 extruder.';
    const bambuSources = printer.adapterType === 'bambu-lab' && Array.isArray(s?.materialSources)
      ? `<div class="ams-source-grid">${s.materialSources.map((source) => {
        const color = normalizeColor(source.color);
        const family = filamentColorFamilyOption(filamentSourceFamily(source));
        const swatchColor = color || family?.representative || null;
        const state = source.present === false
          ? 'Empty'
          : `${source.material || 'Unknown material'}${family ? ` · ${filamentColorFamilyLabel(family)}` : color ? ` · ${color}` : ''}`;
        return `<div class="ams-source${source.active ? ' active' : ''}${source.present === false ? ' empty' : ''}" data-ams-source="${source.protocolIndex}"><div><strong>${escapeHtml(source.label)}</strong><span data-ams-active>${source.active ? 'Active' : ''}</span></div><i class="material-swatch${swatchColor ? '' : ' unknown'}" data-ams-swatch${swatchColor ? ` style="background:${escapeHtml(swatchColor)}"` : ''}></i><small data-ams-state>${escapeHtml(state)}</small>${bambuAmsFilamentControlMarkup(printer,source)}</div>`;
      }).join('')}</div>`
      : '';
    return `<div class="panel material-panel${wideToolheadLayout ? ' material-panel-wide' : ''}">
      <h3>Toolhead status</h3>
      <div class="material-summary" data-material-summary>${escapeHtml(materialSummaryText(tools))}</div>
      ${wideToolheadLayout ? `<div class="material-table-head${manualNozzleColumn ? ' has-nozzle-column' : ''}" aria-hidden="true"><span>Toolhead</span><span>Live information</span><span>Filament configuration</span>${manualNozzleColumn ? '<span>Nozzle</span>' : ''}</div>` : ''}
      <div class="material-grid${tools.length === 1 ? ' single-tool' : ''}${wideToolheadLayout ? ' multi-tool-table' : ''}${manualNozzleColumn ? ' has-nozzle-column' : ''}">${tools.map((tool, toolPosition) => {
        const filament = tool.filament || {};
        const color = materialSwatchColor(filament);
        const stateClass = filament.present === true ? ' filament-loaded' : filament.present === false ? ' filament-missing' : '';
        const configuration = [
          printer.adapterType === 'snapmaker-u1' ? u1FilamentConfigControlMarkup(printer, tool) : '',
          printer.adapterType === 'flashforge-creator5' ? creator5FilamentConfigControlMarkup(printer, tool) : '',
          printer.adapterType === 'bambu-lab' && toolPosition === 0 ? bambuExternalFilamentControlMarkup(printer) : '',
          printer.manufacturer === 'Prusa' ? prusaToolMaterialDesignationMarkup(printer, tool) : '',
          ad5mToolheadTable && toolPosition === 0
            ? flashForgeMaterialDesignationMarkup(printer, filament) : ''
        ].filter(Boolean).join('');
        // Per-tool nozzle designation is only shown with multiple tools.
        // In CORE One+ Standard mode the printer has toolNozzleDesignation
        // capability too, but the actual single nozzle uses the shared
        // nozzleDesignation API/control instead.
        const nozzleConfiguration = capabilities.toolNozzleDesignation && tools.length > 1
          ? toolNozzleDesignationMarkup(printer, tool, tools.length)
          : capabilities.nozzleDesignation && toolPosition === 0
            ? `${flashForgeNozzleDesignationMarkup(printer, tool)}${tools.length > 1 ? `<div class="field-help shared-nozzle-help">This designation applies to all ${tools.length} toolheads.</div>` : ''}`
            : '';
        const nozzleFallback = capabilities.nozzleDesignation && toolPosition > 0
          ? 'Uses shared printer designation'
          : 'No manual nozzle assignment';
        if (wideToolheadLayout) {
          const configurationFallback = printer.adapterType === 'flashforge-creator5'
            ? 'Live data only'
            : 'No per-tool controller configuration is available.';
          return `<div class="material-tool material-tool-row${stateClass}" data-material-tool="${tool.index}">
            <div class="material-tool-cell material-tool-identity">
              <div class="material-tool-head"><strong>T${tool.index}${tool.active ? ' · active' : ''}</strong><span class="material-swatch${color ? '' : ' unknown'}" data-material-swatch style="${color ? `background:${escapeHtml(color)}` : ''}" title="${escapeHtml(color || 'Colour unknown')}"></span></div>
              <span data-material-presence="${tool.index}">${escapeHtml(filamentPresenceText(filament))}</span>
            </div>
            <div class="material-tool-cell material-tool-information">
              <b data-material-name="${tool.index}">${escapeHtml(filamentMaterialName(filament))}</b>
              ${capabilities.toolheadNozzleStatus ? `<small data-tool-nozzle="${tool.index}">${escapeHtml(`${nozzleDiameterText(tool.nozzleDiameter)}${tool.nozzleVolumeType ? ` · ${tool.nozzleVolumeType}` : ''}`)}</small>` : ''}
              ${capabilities.toolheadNozzleStatus ? `<small data-tool-offset="${tool.index}">${escapeHtml(toolOffsetText(tool.offset))}</small>` : ''}
              <small data-material-meta="${tool.index}">${escapeHtml(filamentMetaText(filament))}</small>
              ${(['snapmaker-u1','flashforge-ad5m','flashforge-creator5','bambu-lab'].includes(printer.adapterType) || printer.manufacturer === 'Prusa') ? `<small class="material-rgb${filamentColorDisplayText(filament) ? '' : ' hidden'}" data-material-rgb="${tool.index}">${escapeHtml(filamentColorDisplayText(filament) || '')}</small>` : ''}
            </div>
            ${showConfigurationColumn ? `<div class="material-tool-cell material-tool-configuration${configuration ? '' : ' read-only'}">
              ${configuration || `<span class="subtle">${escapeHtml(configurationFallback)}</span>`}
            </div>` : ''}
            ${manualNozzleColumn ? `<div class="material-tool-cell material-tool-nozzle${nozzleConfiguration ? '' : ' read-only'}">
              ${nozzleConfiguration || `<span class="subtle">${escapeHtml(nozzleFallback)}</span>`}
            </div>` : ''}
          </div>`;
        }
        return `<div class="material-tool${stateClass}" data-material-tool="${tool.index}">
          <div class="material-tool-head"><strong>T${tool.index}${tool.active ? ' · active' : ''}</strong><span class="material-swatch${color ? '' : ' unknown'}" data-material-swatch style="${color ? `background:${escapeHtml(color)}` : ''}" title="${escapeHtml(color || 'Colour unknown')}"></span></div>
          <b data-material-name="${tool.index}">${escapeHtml(filamentMaterialName(filament))}</b>
          <span data-material-presence="${tool.index}">${escapeHtml(filamentPresenceText(filament))}</span>
          ${capabilities.toolheadNozzleStatus ? `<small data-tool-nozzle="${tool.index}">${escapeHtml(`${nozzleDiameterText(tool.nozzleDiameter)}${tool.nozzleVolumeType ? ` · ${tool.nozzleVolumeType}` : ''}`)}</small>` : ''}
          ${capabilities.toolheadNozzleStatus ? `<small data-tool-offset="${tool.index}">${escapeHtml(toolOffsetText(tool.offset))}</small>` : ''}
          <small data-material-meta="${tool.index}">${escapeHtml(filamentMetaText(filament))}</small>
          ${(['snapmaker-u1','flashforge-ad5m','flashforge-creator5','bambu-lab'].includes(printer.adapterType) || printer.manufacturer === 'Prusa') ? `<small class="material-rgb${filamentColorDisplayText(filament) ? '' : ' hidden'}" data-material-rgb="${tool.index}">${escapeHtml(filamentColorDisplayText(filament) || '')}</small>` : ''}
          ${configuration}
        </div>`;
      }).join('')}</div>
      ${bambuSources}
      ${printer.adapterType === 'flashforge-ad5m' && !ad5mToolheadTable ? flashForgeMaterialDesignationMarkup(printer, tools[0]?.filament || {}) : ''}
      ${((['flashforge-ad5m','flashforge-creator5'].includes(printer.adapterType) || printer.manufacturer === 'Prusa') && !(wideToolheadLayout && capabilities.nozzleDesignation)) ? flashForgeNozzleDesignationMarkup(printer, tools[0] || {}) : ''}
      ${toolConfigurationMarkup(printer, limits)}
      <div class="field-help material-help">${escapeHtml(materialHelp)}</div>
    </div>`;
  })() : '';
  const toolOffsetCalibrationMarkup = capabilities.toolheadOffsetCalibration ? (() => {
    const calibration = s?.toolOffsetCalibration || {};
    const calibrationTools = Array.isArray(calibration.tools) && calibration.tools.length
      ? calibration.tools
      : [0,1,2,3].map((index) => ({ index, result:null }));
    return `<div id="toolOffsetCalibrationPanel" class="tool-offset-calibration hidden">
      <div class="tool-offset-calibration-head"><strong>U1 XYZ toolhead offset calibration</strong><span data-tool-calibration-state>${escapeHtml(toolCalibrationStateText(calibration))}</span></div>
      <div class="field-help">Follows the stock U1 touchscreen sequence. Start once with the build plate fitted: the printer enters calibration mode, preheats/homes, then prepares T0 and moves it to the front. After you manually clean the nozzle, confirm that clean and the controller will cool it and automatically prepare the next toolhead. The sequence walks T0 → T1 → T2 → T3 without requiring you to select each head yourself.</div>
      <div class="calibration-actions">
        <button type="button" class="secondary" data-tool-offset-action="start">1 · Start cleaning sequence</button>
      </div>
      <div class="calibration-stage-title">2 · Clean all four toolheads</div>
      <div class="calibration-clean-grid">${calibrationTools.map((tool) => `<div class="calibration-clean-tool"><div><strong>T${tool.index}</strong><small data-calibration-clean="${tool.index}">${escapeHtml(calibrationCleanText(tool, calibration))}</small></div><div class="calibration-tool-actions"><button type="button" class="secondary" data-tool-offset-action="advance-cleaning" data-tool-index="${tool.index}" aria-label="T${tool.index} cleaned${tool.index < 3 ? `, continue to T${tool.index + 1}` : ', complete cleaning stage'}" title="${tool.index < 3 ? `T${tool.index} cleaned — continue to T${tool.index + 1}` : 'T3 cleaned — complete cleaning stage'}"${calibrationCleaningToolIndex(calibration) === tool.index ? '' : ' disabled'}>Cleaned</button></div></div>`).join('')}</div>
      <div class="field-help calibration-hot-warning">The selected nozzle may be hot. Wait until printer motion stops and use the same cleaning method/tools you normally use from the U1 touchscreen; do not touch the nozzle directly.</div>
      <div class="calibration-actions">
        <button type="button" class="secondary" data-tool-offset-action="check-plate">3 · Verify plate & start probes</button>
      </div>
      <div class="calibration-stage-title">4 · Automatic XYZ probing</div>
      <div class="field-help">After the build plate removal check succeeds, the U1 touchscreen/firmware continues through the stock T0 → T1 → T2 → T3 XYZ offset measurements automatically. Do not start a second probe from the controller; live results appear below as each toolhead completes.</div>
      <div class="calibration-tool-grid">${calibrationTools.map((tool) => `<div class="calibration-tool"><div><strong>T${tool.index}</strong><small data-calibration-result="${tool.index}">${escapeHtml(calibrationResultText(tool.result))}</small></div></div>`).join('')}</div>
      <div class="calibration-actions">
        <button type="button" class="secondary" data-tool-offset-action="save">Save results</button>
        <button type="button" class="danger" data-tool-offset-action="exit">Finish / exit</button>
      </div>
      <div class="field-help">The U1 automatically saves after all four successful probes; Save results is provided for recovery/retry workflows. If the printer rejects a step, correct the condition shown by the U1 and retry that step rather than forcing motion.</div>
    </div>`;
  })() : '';
  printerDetail.innerHTML = `<div class="detail-shell">
    ${printerDetailHeaderMarkup(printer)}
    <div id="detailError" class="error detail-error-banner${fileLoadError ? '' : ' hidden'}" role="alert" aria-live="assertive">${fileLoadError ? escapeHtml(`Could not load files: ${fileLoadError}`) : ''}</div>
    <div id="detailConnectionError" class="error hidden" role="alert" aria-live="assertive"></div>
    ${printerDetailActivityMarkup(printer)}
    ${printer.licenseActive === false ? '<div class="license-detail-warning">This printer is inactive because it does not have a selected licence slot. Live monitoring and safety controls remain available, but new jobs and normal controller commands are disabled.</div>' : ''}
    ${printer.adapterType === 'bambu-lab' ? `<div class="file-warning">Experimental Bambu ${escapeHtml(printer.model || '')} support: validate behavior carefully before relying on unattended printing.${['A1','A1 Mini'].includes(printer.model) ? ' Single-material A1-series .gcode starts remain experimental until validated on physical hardware; multi-material AMS Lite jobs require sliced .3mf.' : ''}</div>` : ''}
    ${printerDetailTabsMarkup()}
    <div class="printer-detail-tab-panels">
      <section id="detailTabToolheads" class="printer-detail-tab-panel" role="tabpanel" aria-labelledby="printer-detail-tab-toolheads" data-detail-panel="toolheads"></section>
      <section id="detailTabCamera" class="printer-detail-tab-panel" role="tabpanel" aria-labelledby="printer-detail-tab-camera" data-detail-panel="camera"></section>
      <section id="detailTabFiles" class="printer-detail-tab-panel" role="tabpanel" aria-labelledby="printer-detail-tab-files" data-detail-panel="files"></section>
      <section id="detailTabTemperature" class="printer-detail-tab-panel" role="tabpanel" aria-labelledby="printer-detail-tab-temperature" data-detail-panel="temperature"></section>
      <section id="detailTabJob" class="printer-detail-tab-panel" role="tabpanel" aria-labelledby="printer-detail-tab-job" data-detail-panel="job"></section>
      <section id="detailTabManagement" class="printer-detail-tab-panel" role="tabpanel" aria-labelledby="printer-detail-tab-management" data-detail-panel="management"></section>
    </div>
    ${wideToolheadLayout ? materialStatusMarkup : ''}
    <div class="detail-grid">
      <div class="detail-column detail-column-left">
        ${detailCameraMarkup(printer)}
        <div class="panel current-job-panel">
          <h3>Current job</h3>
          <div class="job"><span class="job-name" data-detail-file>${escapeHtml(s?.fileName || 'No active job')}</span><b data-detail-progress>${Math.round(s?.progress || 0)}%</b></div>
          <div class="progress"><span data-detail-progress-bar style="width:${Math.round(s?.progress || 0)}%"></span></div>
          <div class="job-meta"><span>Layer <b data-detail-layer>—</b></span><span>Remaining <b data-detail-remaining>—</b></span></div>
          <div class="mini-actions">
            <button class="attention" data-job="pause"${disabled(capabilities.jobControl)}>Pause</button>
            <button class="positive" data-job="resume"${disabled(capabilities.jobControl)}>Resume</button>
            <button class="danger" data-job="cancel"${disabled(capabilities.jobControl)}>Cancel</button>
          </div>
        </div>
        <div class="panel printer-files-panel">
          <div class="file-heading"><h3>Files on printer</h3><span class="subtle">${escapeHtml(fileSourceLabel)}</span></div>
          ${fileUploadMarkup}
          ${capabilities.levelBeforePrint ? '<label class="checkbox-label"><input type="checkbox" id="levelBeforePrint" checked /> Level bed before print</label>' : '<div class="field-help">This printer uses the start G-code embedded in the uploaded file; controller-side pre-print levelling is not available.</div>'}
          ${capabilities.flowCalibrationBeforePrint ? '<label class="checkbox-label"><input type="checkbox" id="flowCalibrationBeforePrint" /> Flow calibration before print</label>' : ''}
          ${files.length > 10 ? `<input id="fileSearch" class="file-search" type="search" placeholder="Filter ${files.length} files…" autocomplete="off" />` : ''}
          ${fileWarningMarkup}
          <div class="file-list" id="printerFileList">${fileListMarkup}<div id="fileNoMatches" class="subtle hidden">No matching files.</div></div>
          ${capabilities.printToolMapping || capabilities.materialSlotMapping ? '<div id="printSetupPanel" class="print-setup-panel hidden"></div>' : ''}
        </div>
      </div>
      <div class="detail-column detail-column-right">
        <div class="panel temperature-panel">
          <h3>Temperature</h3>
          ${toolTemperatureMarkup}
          <div class="control-row"><label>Bed target<input id="bedInput" type="number" min="0" max="${maxBedC}" value="${s?.bed.target || 0}"${disabled(capabilities.bedTemperature)} /></label><span class="subtle" data-bed-now>${s?.bed.actual?.toFixed(0) || '—'} °C now</span><button class="secondary" data-set-temp="bed"${disabled(capabilities.bedTemperature)}>Set</button></div>
          ${chamberTemperatureMarkup}
        </div>
        ${wideToolheadLayout ? '' : materialStatusMarkup}
        ${capabilities.chamberPreheat ? `<div class="panel chamber-preheat-panel">
          <h3>Chamber preheat</h3>
          <p class="subtle">${nativeChamberPreheat
            ? 'Uses the Creator 5 Pro native heated chamber. The controller holds the chamber target for a bounded period and reasserts it if the printer clears the target.'
            : printer.adapterType === 'snapmaker-u1'
              ? 'Uses the build plate as the heat source and the U1 stock PREHEAT_CHAMBER mode for circulation: 60% inner purifier fan, exhaust off. The controller keeps the session bounded and holds the bed setpoint.'
              : 'Uses the build plate as the chamber heat source. The controller holds the normal bed setpoint for a bounded period and reasserts it if idle firmware clears it.'}</p>
          <div class="preheat-fields">
            <label>${nativeChamberPreheat ? 'Chamber target °C' : 'Bed setpoint °C'}<input id="preheatTemperatureInput" type="number" min="${preheatMinC}" max="${preheatMaxC}" value="${Math.max(preheatMinC, Math.min(preheatMaxC, Number(nativeChamberPreheat ? s?.chamber?.target || 50 : s?.bed?.target || 90) || (nativeChamberPreheat ? 50 : 90)))}" /></label>
            <label>Duration minutes<input id="preheatDurationInput" type="number" min="1" max="${preheatMaxMinutes}" value="45" /></label>
          </div>
          <div class="preheat-status" data-preheat-status>Not active</div>
          <div class="mini-actions">
            <button class="primary" data-preheat-start>Start chamber preheat</button>
            <button class="danger" data-preheat-stop disabled>Stop preheat</button>
          </div>
          <div class="field-help">Maximum ${nativeChamberPreheat ? 'chamber target' : 'bed setpoint'} ${preheatMaxC} °C · maximum session ${preheatMaxMinutes} minutes · sessions never resume after controller restart.</div>
        </div>` : ''}
        <div class="panel fans-panel">
          <h3>Fans</h3>
          <div class="control-row"><label>Part cooling %<input id="coolingFanInput" type="number" min="0" max="100" value="${s?.coolingFan || 0}"${disabled(capabilities.coolingFan)} /></label><span></span><button class="secondary" data-set-fan="coolingFan"${disabled(capabilities.coolingFan)}>Set</button></div>
          ${capabilities.chamberFan ? `<div class="control-row"><label>Chamber fan %<input id="chamberFanInput" type="number" min="0" max="100" value="${s?.chamberFan || 0}" /></label><span class="subtle" data-chamber-fan-now>${Math.round(Number(s?.chamberFan) || 0)}% now</span><button class="secondary" data-set-fan="chamberFan">Set</button></div>` : ''}
          ${capabilities.filtration && limits.filtrationSpeed ? `
            <div class="control-row"><label>Internal filter %<input id="internalFilterInput" type="number" min="${Number(limits.filtrationSpeed.min ?? 0)}" max="${Number(limits.filtrationSpeed.max ?? 100)}" value="${Math.round(Number(s?.filtration?.internal) || 0)}"${disabled(s?.filtration?.available !== false)} /></label><span class="subtle" data-internal-filter-now>${Math.round(Number(s?.filtration?.internal) || 0)}% now</span><button class="secondary" data-set-filtration="internal"${disabled(s?.filtration?.available !== false)}>Set</button></div>
            <div class="control-row"><label>Exhaust filter %<input id="externalFilterInput" type="number" min="${Number(limits.filtrationSpeed.min ?? 0)}" max="${Number(limits.filtrationSpeed.max ?? 100)}" value="${Math.round(Number(s?.filtration?.external) || 0)}"${disabled(s?.filtration?.available !== false)} /></label><span class="subtle" data-external-filter-now>${Math.round(Number(s?.filtration?.external) || 0)}% now</span><button class="secondary" data-set-filtration="external"${disabled(s?.filtration?.available !== false)}>Set</button></div>
          ` : `<div class="mini-actions"><button class="secondary" data-filter="internal:on"${disabled(capabilities.filtration && s?.filtration?.available !== false)}>Internal filter on</button><button class="secondary" data-filter="internal:off"${disabled(capabilities.filtration && s?.filtration?.available !== false)}>Internal off</button><button class="secondary" data-filter="external:on"${disabled(capabilities.filtration && s?.filtration?.available !== false)}>External filter on</button><button class="secondary" data-filter="external:off"${disabled(capabilities.filtration && s?.filtration?.available !== false)}>External off</button></div>`}
          ${capabilities.filtration ? `<div class="field-help" data-filtration-now>${s?.filtration?.available === false ? 'Purifier hardware not detected' : `Internal ${Math.round(Number(s?.filtration?.internal) || 0)}% · Exhaust ${Math.round(Number(s?.filtration?.external) || 0)}%${s?.filtration?.internalRpm != null ? ` · ${Math.round(Number(s.filtration.internalRpm))} RPM` : ''}`}</div>` : ''}
        </div>
        <div class="panel maintenance-panel">
          <h3>Maintenance</h3>
          <div class="maintenance-tracking-summary" data-maintenance-tracking-summary>${escapeHtml(maintenanceStatusText(printer))}</div>
          <div class="mini-actions"><button class="primary" data-level${disabled(capabilities.bedLeveling)}>Bed level</button><button class="secondary" data-camera-open${disabled(capabilities.camera)}>Restart camera</button>${capabilities.toolheadOffsetCalibration ? '<button class="primary" data-tool-offset-open>XYZ tool offsets</button>' : ''}</div>
          ${printer.adapterType === 'snapmaker-u1' && capabilities.bedLeveling ? `<div class="field-help bed-level-status${u1BedLevelStatus(printer).active ? ' active' : ''}" data-bed-level-status>${escapeHtml(u1BedLevelStatus(printer).text)}</div>` : ''}
          ${toolOffsetCalibrationMarkup}
        </div>
        <div class="panel diagnostics-panel">
          <h3>Diagnostics</h3>
          <div><span>Manufacturer</span><b>${escapeHtml(printer.manufacturer || 'Unknown')}</b></div>
          <div><span>Model</span><b>${escapeHtml(printerModelLabel(printer) || 'Unknown')}</b></div>
          <div><span>Adapter</span><b>${escapeHtml(printer.adapterType || 'unknown')}</b></div>
          <div><span>Serial</span><b>${escapeHtml(printer.serialNumber || '—')}</b></div>
          <div><span>Firmware</span><b>${escapeHtml(s?.firmwareVersion || '—')}</b></div>
          <div><span>Printer-reported name</span><b>${escapeHtml(s?.printerName || '—')}</b></div>
          <div><span>Last seen</span><b>${escapeHtml(formatLastSeen(printer.lastSeen))}</b></div>
          <div><span>Failures</span><b>${printer.consecutiveFailures || 0}</b></div>
          <div><span>Camera</span><b data-camera-health>${escapeHtml(printer.cameraHealth?.state || 'idle')}</b></div>
        </div>
        <div class="panel printer-management-panel">
          <h3>Printer management</h3>
          ${window.__PFC_PREACT_DETAIL__ ? `<div class="printer-management-control-row">
            <div data-preact-printer-management></div>
            <div class="mini-actions printer-management-remove"><button class="danger" data-remove>Remove printer</button></div>
          </div>` : `<label>Controller name<input data-printer-name type="text" maxlength="80" value="${escapeHtml(printer.name)}" autocomplete="off" /></label>
          <div class="mini-actions"><button class="secondary" data-rename>Rename printer</button><button class="danger" data-remove>Remove printer</button></div>
          <div class="field-help" data-rename-status>This changes only the name shown by Print Farm Controller; the printer's own name is not modified.</div>`}
        </div>
      </div>
    </div>
  </div>`;
  const detailGrid = printerDetail.querySelector('.detail-grid');
  const detailTabPanel = (name) => printerDetail.querySelector(`[data-detail-panel="${name}"]`);
  const appendDetailPanel = (tabName, element) => {
    if (element) detailTabPanel(tabName)?.append(element);
  };
  const appendUnavailablePanel = (tabName, title, message) => {
    const panel = detailTabPanel(tabName);
    if (!panel) return;
    const placeholder = document.createElement('div');
    placeholder.className = 'panel detail-tab-unavailable';
    placeholder.innerHTML = `<h3>${escapeHtml(title)}</h3><div class="subtle">${escapeHtml(message)}</div>`;
    panel.append(placeholder);
  };

  const materialPanel = printerDetail.querySelector('.material-panel');
  if (materialPanel) appendDetailPanel('toolheads', materialPanel);
  else appendUnavailablePanel('toolheads', 'Toolheads', 'Toolhead material and configuration information is not available for this printer.');

  const cameraElement = printerDetail.querySelector('.detail-camera');
  if (cameraElement) {
    const cameraPanel = document.createElement('div');
    cameraPanel.className = 'panel detail-camera-panel';
    cameraPanel.innerHTML = '<h3>Camera</h3>';
    cameraPanel.append(cameraElement);
    appendDetailPanel('camera', cameraPanel);
  } else {
    appendUnavailablePanel('camera', 'Camera', 'Camera support is not available for this printer.');
  }

  appendDetailPanel('files', printerDetail.querySelector('.printer-files-panel'));
  appendDetailPanel('temperature', printerDetail.querySelector('.temperature-panel'));
  appendDetailPanel('temperature', printerDetail.querySelector('.chamber-preheat-panel'));
  appendDetailPanel('temperature', printerDetail.querySelector('.fans-panel'));
  appendDetailPanel('job', printerDetail.querySelector('.current-job-panel'));

  const managementPanel = detailTabPanel('management');
  if (managementPanel) {
    const managementLeft = document.createElement('div');
    managementLeft.className = 'management-tab-column management-tab-column-left';
    const managementRight = document.createElement('div');
    managementRight.className = 'management-tab-column management-tab-column-right';
    managementPanel.append(managementLeft, managementRight);

    const maintenancePanel = printerDetail.querySelector('.maintenance-panel');
    const diagnosticsPanel = printerDetail.querySelector('.diagnostics-panel');
    const printerManagementPanel = printerDetail.querySelector('.printer-management-panel');
    if (maintenancePanel) managementLeft.append(maintenancePanel);
    if (printerManagementPanel) managementLeft.append(printerManagementPanel);
    if (diagnosticsPanel) managementRight.append(diagnosticsPanel);
  }
  detailGrid?.remove();

  for (const name of ['files','temperature','job','management']) {
    const panel = detailTabPanel(name);
    if (panel && !panel.children.length) {
      appendUnavailablePanel(name, name === 'job' ? 'Current job' : name[0].toUpperCase() + name.slice(1), 'No information is available for this printer.');
    }
  }

  if (!window.__PFC_PREACT_DETAIL__) {
    const detailTabs = Array.from(printerDetail.querySelectorAll('[data-detail-tab]'));
    for (const tab of detailTabs) {
      tab.onclick = () => activatePrinterDetailTab(tab.dataset.detailTab);
      tab.onkeydown = (event) => {
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
        event.preventDefault();
        const currentIndex = detailTabs.indexOf(tab);
        const nextIndex = event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? detailTabs.length - 1
            : (currentIndex + (event.key === 'ArrowRight' ? 1 : -1) + detailTabs.length) % detailTabs.length;
        activatePrinterDetailTab(detailTabs[nextIndex]?.dataset.detailTab, { focus:true });
      };
    }
  }
  activatePrinterDetailTab(printerDetailTabByPrinter.get(id) || 'toolheads');
  if (!printerDialog.open) printerDialog.showModal();
  publishPrinterDetailState(printer);
  updateOpenPrinterTelemetry();

  const printerUploadButton = printerDetail.querySelector('[data-printer-file-upload]');
  const printerUploadInput = printerDetail.querySelector('[data-printer-file-upload-input]');
  const printerUploadStatus = printerDetail.querySelector('[data-printer-file-upload-status]');
  if (printerUploadButton && printerUploadInput) {
    printerUploadButton.onclick = () => printerUploadInput.click();
    printerUploadInput.onchange = async () => {
      const file = printerUploadInput.files?.[0];
      if (!file) return;
      const extension = `.${String(file.name || '').split('.').pop().toLowerCase()}`;
      if (uploadExtensions.length && !uploadExtensions.includes(extension)) {
        showPrinterDetailError(new Error(`Unsupported file type. Use ${uploadExtensions.join(', ')}`));
        printerUploadInput.value = '';
        return;
      }
      if (file.size > 512 * 1024 * 1024) {
        showPrinterDetailError(new Error('File exceeds the 512 MB upload limit.'));
        printerUploadInput.value = '';
        return;
      }
      printerUploadButton.disabled = true;
      if (printerUploadStatus) printerUploadStatus.textContent = `Uploading ${file.name}…`;
      try {
        const response = await fetch(`/api/printers/${encodeURIComponent(id)}/files`, {
          method:'POST',
          headers:{ 'content-type':'application/octet-stream', 'x-file-name':encodeURIComponent(file.name) },
          body:file
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || `Upload failed (${response.status})`);
        await openPrinter(id);
        const refreshedStatus = printerDetail.querySelector('[data-printer-file-upload-status]');
        if (refreshedStatus) refreshedStatus.textContent = `Uploaded and verified ${result.fileName || file.name}`;
      } catch (error) {
        showPrinterDetailError(error);
        if (printerUploadStatus) printerUploadStatus.textContent = `Supported: ${uploadExtensions.join(', ')}`;
      } finally {
        printerUploadInput.value = '';
        if (printerUploadButton.isConnected) printerUploadButton.disabled = false;
      }
    };
  }

  const liveCamera = printerDetail.querySelector('img.detail-camera');
  liveCamera?.addEventListener('error', () => {
    if (!liveCamera.isConnected) return;
    const placeholder = document.createElement('div');
    placeholder.className = 'detail-camera camera-placeholder';
    placeholder.textContent = 'Camera stream unavailable — use Restart camera to retry';
    liveCamera.replaceWith(placeholder);
  }, { once: true });

  const showError = showPrinterDetailError;

  const fileSearch = printerDetail.querySelector('#fileSearch');
  if (fileSearch) {
    fileSearch.addEventListener('input', () => {
      const query = fileSearch.value.trim().toLowerCase();
      let visible = 0;
      printerDetail.querySelectorAll('[data-file-entry]').forEach((row) => {
        const name = row.querySelector('.file-name')?.textContent?.toLowerCase() || '';
        const matches = !query || name.includes(query);
        row.classList.toggle('hidden', !matches);
        if (matches) visible++;
      });
      printerDetail.querySelector('#fileNoMatches')?.classList.toggle('hidden', visible !== 0);
    });
  }

  printerDetail.querySelector('[data-detail-close]').onclick = () => printerDialog.close();
  printerDetail.querySelectorAll('[data-job]').forEach((btn) => btn.onclick = () => command(id, 'job', { action: btn.dataset.job }).catch(showError));
  printerDetail.querySelectorAll('[data-queue-file]').forEach((btn) => btn.onclick = async () => {
    try {
      if (printer.capabilities?.printToolMapping || printer.capabilities?.materialSlotMapping) {
        btn.disabled = true;
        const original = btn.textContent;
        btn.textContent = 'Reading…';
        try {
          const setup = await api(`/api/printers/${encodeURIComponent(id)}/print-setup?fileName=${encodeURIComponent(btn.dataset.queueFile)}`);
          if (printer.capabilities?.materialSlotMapping) renderBambuPrintSetup(printer, setup, btn.dataset.queueFile, 'queue');
          else if (printer.adapterType === 'flashforge-creator5') renderCreator5PrintSetup(printer, setup, btn.dataset.queueFile, 'queue');
          else renderU1PrintSetup(printer, setup, btn.dataset.queueFile, 'queue');
        } finally {
          btn.disabled = false;
          btn.textContent = original;
        }
        return;
      }
      const leveling = printerDetail.querySelector('#levelBeforePrint')?.checked ?? false;
      const materialCheck = await flashForgeFileMaterialCheck(printer, btn.dataset.queueFile);
      const materialText = flashForgeFileMaterialText(materialCheck, { queue:true });
      if (!confirm(`Add ${btn.dataset.queueFile} to the queue for ${printer.name}?

Bed levelling: ${leveling ? 'yes' : 'no'}${materialText ? `

${materialText}` : ''}

The controller will start it automatically when this printer is idle and all safety checks pass.`)) return;
      await addPrintQueueJob(printer, btn.dataset.queueFile, { levelingBeforePrint:leveling });
      printerDialog.close();
      openQueueAfterPrinterDetails();
    } catch (error) { showError(error); }
  });
  printerDetail.querySelectorAll('[data-delete-printer-file]').forEach((btn) => btn.onclick = async () => {
    const fileName = btn.dataset.deletePrinterFile;
    if (!fileName || !confirm(`Delete ${fileName} from ${printer.name}?\n\nThis deletes only the copy stored on the printer. The Print Library is not affected.\n\nThis cannot be undone.`)) return;
    const original = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Deleting…';
    try {
      await api(`/api/printers/${encodeURIComponent(id)}/files?fileName=${encodeURIComponent(fileName)}`, { method:'DELETE' });
      await openPrinter(id);
    } catch (error) {
      btn.disabled = false;
      btn.textContent = original;
      showError(error);
    }
  });
  printerDetail.querySelectorAll('[data-print-file]').forEach((btn) => btn.onclick = async () => {
    try {
      if (printer.capabilities?.printToolMapping || printer.capabilities?.materialSlotMapping) {
        btn.disabled = true;
        const original = btn.textContent;
        btn.textContent = 'Reading…';
        try {
          const setup = await api(`/api/printers/${encodeURIComponent(id)}/print-setup?fileName=${encodeURIComponent(btn.dataset.printFile)}`);
          if (printer.capabilities?.materialSlotMapping) renderBambuPrintSetup(printer, setup, btn.dataset.printFile);
          else if (printer.adapterType === 'flashforge-creator5') renderCreator5PrintSetup(printer, setup, btn.dataset.printFile);
          else renderU1PrintSetup(printer, setup, btn.dataset.printFile);
        } finally {
          btn.disabled = false;
          btn.textContent = original;
        }
        return;
      }
      const preflight = materialPreflightText(printer);
      const materialCheck = await flashForgeFileMaterialCheck(printer, btn.dataset.printFile);
      const flashForgePreflight = flashForgeFileMaterialText(materialCheck);
      if (!confirm(`Start ${btn.dataset.printFile} on ${printer.name}?${preflight ? `

${preflight}` : ''}${flashForgePreflight ? `

${flashForgePreflight}` : ''}`)) return;
      await command(id, 'print', {
        fileName: btn.dataset.printFile,
        levelingBeforePrint: printerDetail.querySelector('#levelBeforePrint')?.checked ?? false,
        allowMaterialMismatch: materialCheck?.mismatch === true
      });
      printerDialog.close();
    } catch (error) { showError(error); }
  });
  bindColorFamilyDropdowns(printerDetail);
  printerDetail.querySelectorAll('[data-u1-filament-config-control]').forEach((control) => {
    const markDirty = () => { control.dataset.u1FilamentDirty = '1'; };
    control.querySelector('[data-u1-filament-type-input]')?.addEventListener('change', markDirty);
    control.querySelector('[data-u1-filament-color-family-input]')?.addEventListener('change', markDirty);
  });

  printerDetail.querySelectorAll('[data-u1-filament-config-save]').forEach((button) => button.onclick = async () => {
    const toolIndex = Number(button.dataset.u1FilamentConfigSave);
    const typeInput = printerDetail.querySelector(`[data-u1-filament-type-input="${toolIndex}"]`);
    const colorFamilyInput = printerDetail.querySelector(`[data-u1-filament-color-family-input="${toolIndex}"]`);
    const material = String(typeInput?.value || '').trim().toUpperCase();
    const colorFamily = String(colorFamilyInput?.value || '').trim().toLowerCase();
    const colorOption = filamentColorFamilyOption(colorFamily);
    const color = colorOption?.representative || null;
    if (!material) { showError(new Error('Choose a filament type.')); return; }
    if (!colorOption || !color) { showError(new Error('Choose a filament colour family.')); return; }
    const original = button.textContent;
    button.disabled = true;
    button.textContent = 'Setting…';
    try {
      const result = await api(`/api/printers/${id}/filament-config`, { method:'POST', body:JSON.stringify({ toolIndex, material, color }) });
      const tool = printer.status?.tools?.find((item) => Number(item.index) === toolIndex);
      if (tool?.filament) {
        tool.filament.material = result.material;
        tool.filament.materialVariant = result.subtype;
        tool.filament.vendor = result.vendor;
        tool.filament.color = result.color;
        tool.filament.colorFamily = colorFamily;
        tool.filament.materialSource = 'manual';
        tool.filament.manuallyAssigned = true;
        tool.filament.officialFilament = false;
        tool.filament.metadataAvailable = true;
      }
      const control = printerDetail.querySelector(`[data-u1-filament-config-control="${toolIndex}"]`);
      if (control) delete control.dataset.u1FilamentDirty;
      updateOpenPrinterTelemetry();
    } catch (error) { showError(error); }
    finally { button.textContent = original; updateOpenPrinterTelemetry(); }
  });

  bindCreator5FilamentColorDropdowns(printerDetail, printer);

  printerDetail.querySelectorAll('[data-creator5-filament-config-save]').forEach((button) => button.onclick = async () => {
    const toolIndex = Number(button.dataset.creator5FilamentConfigSave);
    const materialInput = printerDetail.querySelector(`[data-creator5-filament-material-input="${toolIndex}"]`);
    const colorInput = printerDetail.querySelector(`[data-creator5-filament-color-input="${toolIndex}"]`);
    const material = String(materialInput?.value || '').trim();
    const color = normalizeColor(colorInput?.value);
    const allowedMaterials = creator5FilamentMaterialOptions(printer);
    const allowedColors = creator5FilamentColorOptions(printer).map((item) => item.hex);
    if (!allowedMaterials.includes(material)) {
      showError(new Error('Choose a Creator 5 filament type from the list.'));
      return;
    }
    if (!color || !allowedColors.includes(color)) {
      showError(new Error('Choose a Creator 5 filament colour from the list.'));
      return;
    }

    const original = button.textContent;
    button.disabled = true;
    button.textContent = 'Setting…';
    try {
      const result = await api(`/api/printers/${id}/filament-config`, {
        method:'POST',
        body:JSON.stringify({ toolIndex, material, color })
      });
      const tool = printer.status?.tools?.find((item) => Number(item.index) === toolIndex);
      if (tool?.filament) {
        tool.filament.material = result.material;
        tool.filament.materialSource = 'printer';
        tool.filament.color = result.color;
        tool.filament.colorSource = 'printer';
        tool.filament.colorFamily = filamentColorFamilyFromHex(result.color);
        tool.filament.colorFamilySource = tool.filament.colorFamily ? 'printer' : null;
        tool.filament.manuallyAssigned = false;
        tool.filament.metadataAvailable = true;
      }
      updateOpenPrinterTelemetry();
    } catch (error) { showError(error); }
    finally { button.disabled = false; button.textContent = original; }
  });

  printerDetail.querySelectorAll('[data-bambu-external-save]').forEach((button)=>button.onclick=async()=>{
    const material=String(printerDetail.querySelector('[data-bambu-external-material]')?.value||'').trim();
    const family=String(printerDetail.querySelector('[data-bambu-external-colour]')?.value||'').trim();
    const color=filamentColorFamilyOption(family)?.representative;
    if(!BAMBU_EXTERNAL_FILAMENT_TYPES.includes(material)||!color){
      showError(new Error('Choose a supported filament type and colour.'));return;
    }
    button.disabled=true;
    try {
      const result=await api(`/api/printers/${id}/filament-config`,{
        method:'POST',body:JSON.stringify({toolIndex:0,material,color})
      });
      applyBambuExternalFilamentResult(printer,result);
      updateOpenPrinterTelemetry();
    } catch(error){showError(error);}
    finally {button.disabled=false;}
  });


  // Legacy fallback, Preact uses the common toolhead-designation save event.
  printerDetail.querySelectorAll('[data-bambu-ams-control]').forEach((control)=>{
    control.addEventListener('change',()=>{control.dataset.dirty='1';});
    const button=control.querySelector('[data-bambu-ams-save]');
    if(!button)return;
    button.onclick=async()=>{
      const unitIndex=Number(control.dataset.amsUnit),slotIndex=Number(control.dataset.amsSlot);
      const source=printer.status?.materialSources?.find((s)=>s.kind==='ams'&&s.unitIndex===unitIndex&&s.slotIndex===slotIndex);
      const edit=bambuAmsFilamentEditState(printer,source);
      if(!edit.enabled){showError(new Error(edit.message));return;}
      const material=String(control.querySelector('[data-bambu-ams-material]')?.value||'').trim();
      const family=String(control.querySelector('[data-bambu-ams-colour]')?.value||'').trim();
      const color=filamentColorFamilyOption(family)?.representative;
      if(!BAMBU_EXTERNAL_FILAMENT_TYPES.includes(material)||!color){
        showError(new Error('Choose a supported AMS filament type and colour.'));return;
      }
      button.disabled=true;
      try{
        const result=await api(`/api/printers/${id}/filament-config`,{
          method:'POST',body:JSON.stringify({toolIndex:0,amsUnitIndex:unitIndex,amsSlotIndex:slotIndex,material,color})
        });
        applyBambuAmsFilamentResult(printer,result);
        control.dataset.dirty='0';
        updateOpenPrinterTelemetry();
      }catch(error){showError(error);}
      finally{button.disabled=!bambuAmsFilamentEditState(printer,
        printer.status?.materialSources?.find((s)=>s.kind==='ams'&&s.unitIndex===unitIndex&&s.slotIndex===slotIndex)).enabled;}
    };
  });

  printerDetail.querySelectorAll('[data-prusa-tool-material-save]').forEach((button) => button.onclick = async () => {
    const toolIndex = Number(button.dataset.prusaToolMaterialSave);
    const materialInput = printerDetail.querySelector(`[data-prusa-tool-material-input="${toolIndex}"]`);
    const colorFamilyInput = printerDetail.querySelector(`[data-prusa-tool-color-family-input="${toolIndex}"]`);
    const material = String(materialInput?.value || '').trim();
    const colorFamily = String(colorFamilyInput?.value || '').trim().toLowerCase();
    const colorOption = filamentColorFamilyOption(colorFamily);
    if (!material) { showError(new Error('Choose a filament type.')); return; }
    if (!colorOption) { showError(new Error('Choose a filament colour family.')); return; }

    const original = button.textContent;
    button.disabled = true;
    button.textContent = 'Saving…';
    try {
      const result = await api(`/api/printers/${id}/tool-material-designation`, {
        method:'POST',
        body:JSON.stringify({ toolIndex, material, colorFamily, color:colorOption.representative })
      });
      const designation = result.designation || {};
      const tool = printer.status?.tools?.find((item) => Number(item.index) === toolIndex);
      const filament = tool?.filament;
      if (filament) {
        filament.material = designation.material || filament.reportedMaterial || null;
        filament.materialSource = designation.material ? 'manual' : (filament.reportedMaterial ? 'printer' : null);
        filament.color = designation.color || filament.reportedColor || null;
        filament.colorSource = designation.color ? 'manual' : (filament.reportedColor ? 'printer' : null);
        filament.colorFamily = designation.colorFamily || filament.reportedColorFamily || null;
        filament.colorFamilySource = designation.colorFamily ? 'manual' : (filament.reportedColorFamily ? 'printer' : null);
        filament.manuallyAssigned = Boolean(designation.material || designation.color || designation.colorFamily);
        filament.metadataAvailable = Boolean(filament.material || filament.color || filament.colorFamily);
      }
      updateOpenPrinterTelemetry();
    } catch (error) { showError(error); }
    finally { button.disabled = false; button.textContent = original; }
  });

  printerDetail.querySelectorAll('[data-tool-nozzle-save]').forEach((button) => button.onclick = async () => {
    const toolIndex = Number(button.dataset.toolNozzleSave);
    const input = printerDetail.querySelector(`[data-tool-nozzle-input="${toolIndex}"]`);
    const nozzleDiameter = Number(input?.value);
    const allowedNozzles = printerNozzleDiameterOptions(printer);
    if (!allowedNozzles.some((value) => Math.abs(value - nozzleDiameter) < 0.0001)) {
      showError(new Error(['prusa-core-one-plus','flashforge-creator5'].includes(printer.adapterType)
        ? 'Choose a nozzle size from the list.'
        : 'Choose a nozzle size from the list, or use Clear.'));
      return;
    }

    const original = button.textContent;
    button.disabled = true;
    button.textContent = 'Saving…';
    try {
      const result = await api(`/api/printers/${id}/tool-nozzle-designation`, {
        method:'POST',
        body:JSON.stringify({ toolIndex, nozzleDiameter })
      });
      const designation = result.designation || {};
      const tool = printer.status?.tools?.find((item) => Number(item.index) === toolIndex);
      if (tool) {
        tool.nozzleDiameter = Number(designation.nozzleDiameter || nozzleDiameter);
        tool.nozzleDiameterSource = 'manual';
        tool.nozzleManuallyAssigned = true;
      }
      updateOpenPrinterTelemetry();
    } catch (error) { showError(error); }
    finally { button.disabled = false; button.textContent = original; }
  });

  printerDetail.querySelectorAll('[data-tool-nozzle-clear]').forEach((button) => button.onclick = async () => {
    const toolIndex = Number(button.dataset.toolNozzleClear);
    const original = button.textContent;
    button.disabled = true;
    button.textContent = 'Clearing…';
    try {
      await api(`/api/printers/${id}/tool-nozzle-designation?toolIndex=${toolIndex}`, { method:'DELETE' });
      const tool = printer.status?.tools?.find((item) => Number(item.index) === toolIndex);
      const reported = Number(tool?.reportedNozzleDiameter);
      if (tool) {
        tool.nozzleDiameter = Number.isFinite(reported) && reported > 0 ? reported : null;
        tool.nozzleDiameterSource = Number.isFinite(reported) && reported > 0 ? 'printer' : null;
        tool.nozzleManuallyAssigned = false;
      }
      const input = printerDetail.querySelector(`[data-tool-nozzle-input="${toolIndex}"]`);
      if (input) input.value = Number.isFinite(reported) && reported > 0 ? String(reported) : '';
      updateOpenPrinterTelemetry();
    } catch (error) { showError(error); }
    finally { button.disabled = false; button.textContent = original; }
  });

  const materialColorFamilyInput = printerDetail.querySelector('[data-material-color-family-input]');

  const materialDesignationSave = printerDetail.querySelector('[data-material-designation-save]');
  if (materialDesignationSave) materialDesignationSave.onclick = async () => {
    const input = printerDetail.querySelector('[data-material-designation-input]');
    const material = String(input?.value || '').trim();
    const colorFamily = String(materialColorFamilyInput?.value || '').trim().toLowerCase();
    if (!material) { showError(new Error('Choose a filament type to assign.')); return; }
    if (!filamentColorFamilyOption(colorFamily)) { showError(new Error('Choose a filament colour family.')); return; }
    const original = materialDesignationSave.textContent;
    materialDesignationSave.disabled = true;
    materialDesignationSave.textContent = 'Saving…';
    try {
      const result = await api(`/api/printers/${id}/material-designation`, { method:'POST', body: JSON.stringify({ material, colorFamily, color:null }) });
      printer.materialDesignation = material;
      printer.materialColorFamilyDesignation = result.materialColorFamilyDesignation || colorFamily;
      printer.materialColorDesignation = null;
      const filament = printer.status?.tools?.[0]?.filament;
      if (filament) {
        if (!filament.reportedMaterial && filament.materialSource === 'printer') filament.reportedMaterial = filament.material || null;
        if (!filament.reportedColor && filament.colorSource === 'printer') filament.reportedColor = filament.color || null;
        filament.material = material;
        filament.materialSource = 'manual';
        filament.colorFamily = printer.materialColorFamilyDesignation;
        filament.colorFamilySource = 'manual';
        filament.color = null;
        filament.colorSource = null;
        filament.manuallyAssigned = true;
        filament.metadataAvailable = true;
        updateOpenPrinterTelemetry();
      }
    } catch (error) { showError(error); }
    finally { materialDesignationSave.disabled = false; materialDesignationSave.textContent = original; }
  };
  const nozzleDesignationSave = printerDetail.querySelector('[data-nozzle-designation-save]');
  if (nozzleDesignationSave) nozzleDesignationSave.onclick = async () => {
    const input = printerDetail.querySelector('[data-nozzle-designation-input]');
    const nozzleDiameter = Number(input?.value);
    const prusaNozzles = printer?.manufacturer === 'Prusa' ? printerNozzleDiameterOptions(printer) : null;
    const valid = prusaNozzles
      ? prusaNozzles.some((value) => Math.abs(value - nozzleDiameter) < 0.0001)
      : Number.isFinite(nozzleDiameter) && nozzleDiameter >= 0.1 && nozzleDiameter <= 1.2;
    if (!valid) {
      showError(new Error(['prusa-core-one-plus','flashforge-ad5m'].includes(printer.adapterType)
        ? 'Choose a nozzle size from the list.'
        : prusaNozzles
          ? 'Choose a nozzle size from the list, or use Clear.'
          : 'Enter a nozzle diameter between 0.1 and 1.2 mm, or use Clear.'));
      return;
    }
    const original = nozzleDesignationSave.textContent;
    nozzleDesignationSave.disabled = true;
    nozzleDesignationSave.textContent = 'Saving…';
    try {
      const result = await api(`/api/printers/${id}/nozzle-designation`, { method:'POST', body:JSON.stringify({ nozzleDiameter }) });
      printer.nozzleDiameterDesignation = result.nozzleDiameterDesignation;
      const tool = printer.status?.tools?.[0];
      if (tool) {
        if (!Number.isFinite(Number(tool.reportedNozzleDiameter)) && tool.nozzleDiameterSource === 'printer' && Number.isFinite(Number(tool.nozzleDiameter))) {
          tool.reportedNozzleDiameter = Number(tool.nozzleDiameter);
        }
        tool.nozzleDiameter = result.nozzleDiameterDesignation;
        tool.nozzleDiameterSource = 'manual';
        tool.nozzleManuallyAssigned = true;
        updateOpenPrinterTelemetry();
      }
    } catch (error) { showError(error); }
    finally { nozzleDesignationSave.disabled = false; nozzleDesignationSave.textContent = original; }
  };
  const nozzleDesignationClear = printerDetail.querySelector('[data-nozzle-designation-clear]');
  if (nozzleDesignationClear) nozzleDesignationClear.onclick = async () => {
    const original = nozzleDesignationClear.textContent;
    nozzleDesignationClear.disabled = true;
    nozzleDesignationClear.textContent = 'Clearing…';
    try {
      await api(`/api/printers/${id}/nozzle-designation`, { method:'DELETE' });
      printer.nozzleDiameterDesignation = null;
      const tool = printer.status?.tools?.[0];
      if (tool) {
        const reported = Number(tool.reportedNozzleDiameter);
        tool.nozzleDiameter = Number.isFinite(reported) && reported > 0 ? reported : null;
        tool.nozzleDiameterSource = tool.nozzleDiameter ? 'printer' : null;
        tool.nozzleManuallyAssigned = false;
        updateOpenPrinterTelemetry();
      }
      const input = printerDetail.querySelector('[data-nozzle-designation-input]');
      if (input) input.value = '';
    } catch (error) { showError(error); }
    finally { nozzleDesignationClear.disabled = false; nozzleDesignationClear.textContent = original; }
  };

  const toolConfigurationSave = printerDetail.querySelector('[data-tool-configuration-save]');
  if (toolConfigurationSave) toolConfigurationSave.onclick = async () => {
    const input = printerDetail.querySelector('[data-tool-configuration-input]');
    const toolCount = Number(input?.value);
    const options = Array.isArray(printer.limits?.toolConfigurations) ? printer.limits.toolConfigurations : [];
    const selected = options.find((option) => Number(option.count) === toolCount);
    if (!selected) {
      showError(new Error('Choose a valid tool configuration for this printer.'));
      return;
    }
    const current = Number(printer.configuredToolCount || printer.limits?.toolCount || options[0]?.count || 1);
    if (toolCount === current) return;
    if (!confirm(`Change ${printer.name} to the ${selected.label || `${toolCount}-tool`} configuration?\n\nThis changes controller scheduling and compatibility rules. It does not change the printer firmware or install hardware.`)) return;
    const original = toolConfigurationSave.textContent;
    toolConfigurationSave.disabled = true;
    toolConfigurationSave.textContent = 'Saving…';
    try {
      await api(`/api/printers/${id}/tool-configuration`, {
        method:'POST',
        body:JSON.stringify({ toolCount })
      });
      await loadInitialFleet();
      await openPrinter(id);
    } catch (error) {
      showError(error);
      toolConfigurationSave.disabled = false;
      toolConfigurationSave.textContent = original;
    }
  };

  printerDetail.querySelectorAll('[data-set-temp]').forEach((btn) => btn.onclick = () => {
    const key = btn.dataset.setTemp;
    const input = printerDetail.querySelector(key === 'nozzle' ? '#nozzleInput' : key === 'chamber' ? '#chamberInput' : '#bedInput');
    command(id, 'temperature', { [key]: Number(input.value) }).catch(showError);
  });
  printerDetail.querySelectorAll('[data-set-tool-temp]').forEach((btn) => btn.onclick = () => {
    const toolIndex = Number(btn.dataset.setToolTemp);
    const input = printerDetail.querySelector(`[data-tool-temp-input="${toolIndex}"]`);
    command(id, 'temperature', { toolIndex, nozzle: Number(input.value) }).catch(showError);
  });
  const preheatStartButton = printerDetail.querySelector('[data-preheat-start]');
  if (preheatStartButton) preheatStartButton.onclick = async () => {
    const temperature = Number(printerDetail.querySelector('#preheatTemperatureInput').value);
    const durationMinutes = Number(printerDetail.querySelector('#preheatDurationInput').value);
    const nativeChamberPreheat = Boolean(printer.capabilities?.chamberTemperatureControl && printer.limits?.chamberPreheatChamberTemperature);
    const targetLabel = nativeChamberPreheat ? 'chamber target' : 'bed setpoint';
    if (!confirm(`Preheat ${printer.name} using a ${temperature} °C ${targetLabel} for ${durationMinutes} minutes?`)) return;
    try {
      const body = nativeChamberPreheat
        ? { chamberTemperature:temperature, durationMinutes }
        : { bedTemperature:temperature, durationMinutes };
      await api(`/api/printers/${id}/chamber-preheat`, { method:'POST', body:JSON.stringify(body) });
    } catch (error) { showError(error); }
  };
  const preheatStopButton = printerDetail.querySelector('[data-preheat-stop]');
  if (preheatStopButton) preheatStopButton.onclick = async () => {
    try {
      const result = await api(`/api/printers/${id}/chamber-preheat`, { method:'DELETE' });
      if (result.warning) showError(new Error(result.warning));
    } catch (error) { showError(error); }
  };
  printerDetail.querySelectorAll('[data-set-fan]').forEach((btn) => btn.onclick = () => {
    const key = btn.dataset.setFan;
    const input = printerDetail.querySelector(key === 'coolingFan' ? '#coolingFanInput' : '#chamberFanInput');
    command(id, 'fans', { [key]: Number(input.value) }).catch(showError);
  });
  printerDetail.querySelectorAll('[data-filter]').forEach((btn) => btn.onclick = () => {
    const [key, value] = btn.dataset.filter.split(':');
    command(id, 'filtration', { [key]: value === 'on' }).catch(showError);
  });
  printerDetail.querySelectorAll('[data-set-filtration]').forEach((btn) => btn.onclick = () => {
    const key = btn.dataset.setFiltration;
    const input = printerDetail.querySelector(key === 'internal' ? '#internalFilterInput' : '#externalFilterInput');
    command(id, 'filtration', { [key]: Number(input.value) }).catch(showError);
  });
  const levelButton = printerDetail.querySelector('[data-level]');
  if (levelButton) levelButton.onclick = () => {
    if (!confirm(`Start bed levelling on ${printer.name}? The printer may heat the bed and move the toolhead during calibration.`)) return;
    command(id, 'level').catch(showError);
  };
  const toolOffsetOpen = printerDetail.querySelector('[data-tool-offset-open]');
  if (toolOffsetOpen) toolOffsetOpen.onclick = () => {
    const panel = printerDetail.querySelector('#toolOffsetCalibrationPanel');
    if (panel) panel.classList.toggle('hidden');
  };
  printerDetail.querySelectorAll('[data-tool-offset-action]').forEach((btn) => btn.onclick = async () => {
    const action = btn.dataset.toolOffsetAction;
    const toolIndex = btn.dataset.toolIndex === undefined ? undefined : Number(btn.dataset.toolIndex);
    if (toolOffsetActionLocks.has(id)) {
      showError(new Error('A U1 XYZ toolhead calibration action is already running. Wait for it to finish before starting another step.'));
      return;
    }
    const confirmations = {
      start: `Start the U1 XYZ toolhead cleaning/calibration sequence on ${printer.name}? Leave the build plate fitted and clear the bed area. The U1 will preheat/home, automatically clean T0 and bring it to the front for your manual nozzle clean.`,
      'advance-cleaning': toolIndex < 3
        ? `Have you manually cleaned T${toolIndex}? Confirming will cool T${toolIndex}, then automatically heat/auto-clean T${toolIndex + 1} and bring it to the front for you.`
        : 'Have you manually cleaned T3? Confirming will cool T3 and complete the four-tool cleaning stage.',
      'check-plate': `All four nozzles should now be manually cleaned and cooled. Remove the U1 build plate, then confirm this check. The printer will verify that the plate has been removed and then automatically continue through the stock T0–T3 XYZ offset measurements.`,
      save: 'Save the completed U1 XYZ offset calibration results?',
      exit: 'Finish and exit the U1 XYZ offset calibration mode?'
    };
    if (confirmations[action] && !confirm(confirmations[action])) return;
    const original = btn.textContent;
    const cleanStatus = action === 'advance-cleaning' && toolIndex !== undefined
      ? printerDetail.querySelector(`[data-calibration-clean="${toolIndex}"]`)
      : null;
    const originalCleanStatus = cleanStatus?.textContent;
    btn.disabled = true;
    btn.textContent = action === 'check-plate' ? 'Verifying…'
      : action === 'advance-cleaning' ? 'Working…'
      : 'Working…';
    if (cleanStatus) {
      cleanStatus.textContent = toolIndex < 3
        ? `Cooling T${toolIndex} · preparing T${toolIndex + 1}…`
        : 'Cooling T3 · finishing cleaning stage…';
    }
    let commandSucceeded = false;
    toolOffsetActionLocks.set(id, { action, toolIndex, startedAt: Date.now() });
    updateOpenPrinterTelemetry();
    try {
      await command(id, 'tool-offset-calibration', { action, ...(toolIndex !== undefined ? { toolIndex } : {}) });
      commandSucceeded = true;
      if (action === 'exit') printerDetail.querySelector('#toolOffsetCalibrationPanel')?.classList.add('hidden');
    } catch (error) { showError(error); }
    finally {
      btn.textContent = original;
      toolOffsetActionLocks.delete(id);
      updateOpenPrinterTelemetry();
      if (!commandSucceeded && cleanStatus && originalCleanStatus != null) cleanStatus.textContent = originalCleanStatus;
    }
  });
  const cameraOpenButton = printerDetail.querySelector('[data-camera-open]');
  if (cameraOpenButton) cameraOpenButton.onclick = async () => {
    try {
      const { cameraUrl } = await api(`/api/printers/${id}/camera`, { method:'POST', body:'{}' });
      const current = printerDetail.querySelector('.detail-camera');
      if (current) {
        const img = document.createElement('img');
        img.className = 'detail-camera';
        img.alt = `${printer.name} camera`;
        img.src = `${cameraUrl}${cameraUrl.includes('?') ? '&' : '?'}_=${Date.now()}`;
        current.replaceWith(img);
      }
    } catch (error) { showError(error); }
  };
  // No Preact rename button exists at this point; a single async event bridge
  // handles the controlled editor. The legacy handler remains the fallback.
  const renameButton = window.__PFC_PREACT_DETAIL__ ? null : printerDetail.querySelector('[data-rename]');
  const renameInput = printerDetail.querySelector('[data-printer-name]');
  if (renameButton && renameInput) renameButton.onclick = async () => {
    const nextName = renameInput.value.trim();
    if (!nextName) { showError(new Error('Printer name is required')); return; }
    if (nextName === printer.name) return;
    renameButton.disabled = true;
    const originalText = renameButton.textContent;
    renameButton.textContent = 'Renaming…';
    try {
      const result = await api(`/api/printers/${id}/name`, { method:'PUT', body:JSON.stringify({ name:nextName }) });
      printer.name = result.printer.name;
      renameInput.value = printer.name;
      publishPrinterDetailState(printer);
      const heading = printerDetail.querySelector('[data-detail-name]');
      if (heading) heading.textContent = printer.name;
      const status = printerDetail.querySelector('[data-rename-status]');
      if (status) status.textContent = `Controller name changed to ${printer.name}. Printer-reported name is unchanged.`;
    } catch (error) { showError(error); }
    finally { renameButton.disabled = false; renameButton.textContent = originalText; }
  };

  printerDetail.querySelector('[data-remove]').onclick = async () => {
    if (!confirm(`Remove ${printer.name} from this controller?`)) return;
    try {
      await api(`/api/printers/${id}`, { method:'DELETE' });
      printerDialog.close();
      currentPrinterId = null;
    } catch (error) { showError(error); }
  };
}


function applyBambuExternalFilamentResult(printer,result) {
  const color=normalizeColor(result.color);
  const material=String(result.material||'').trim().toUpperCase();
  const source=printer.status?.materialSources?.find((item)=>item.kind==='external');
  if(source){
    source.material=material;
    source.color=color;
    source.colorFamily=filamentColorFamilyFromHex(color);
    source.present=true;
  }
  if(source?.active){
    const filament=printer.status?.tools?.[0]?.filament;
    if(filament){
      filament.material=material;filament.color=color;
      filament.colorFamily=filamentColorFamilyFromHex(color);
      filament.materialSource='printer';filament.colorSource='printer';
      filament.metadataAvailable=true;
    }
  }
}


function applyBambuAmsFilamentResult(printer,result) {
  const source=printer.status?.materialSources?.find((item)=>item.kind==='ams'
    && item.unitIndex===result.unitIndex && item.slotIndex===result.slotIndex);
  if(!source)return;
  const material=String(result.material||'').trim().toUpperCase();
  const color=normalizeColor(result.color);
  source.material=material;source.color=color;
  source.colorFamily=filamentColorFamilyFromHex(color);
  if(source.active){
    const filament=printer.status?.tools?.[0]?.filament;
    if(filament){
      filament.material=material;filament.color=color;
      filament.colorFamily=filamentColorFamilyFromHex(color);
      filament.materialSource='printer';filament.colorSource='printer';
      filament.metadataAvailable=true;
    }
  }
}

const pendingToolheadDesignations=new Set();

// These are controller-metadata operations, not motion/heater commands.
// Device-side Snapmaker U1 and Creator 5 filament writes intentionally stay
// with their existing idle/RFID/palette/verification handlers.
async function performToolheadDesignation(action) {
  const printerId=String(action.printerId||'');
  const printer=fleet.find((item)=>item.id===printerId);
  if(!printer || !printerDialog.open || currentPrinterId!==printerId || printer.licenseActive===false)
    throw new Error('Printer is no longer open or is read-only.');
  const mode=String(action.mode||'');
  const operation=action.operation==='clear'?'clear':'save';
  const toolIndex=Number(action.toolIndex);
  const data=action.values||{};
  const options=printerToolheadControlState(printer);
  const control=options.find((item)=>item.mode===mode&&item.toolIndex===toolIndex);
  if(!control||!control.enabled)throw new Error('This printer does not support that designation.');
  if(operation==='clear'&&!control.canClear)throw new Error('Clearing this designation is not supported.');
  const tool=printer.status?.tools?.find((item)=>Number(item.index)===toolIndex);
  const key=`${printerId}:${mode}:${toolIndex}`;
  if(pendingToolheadDesignations.has(key))throw new Error('A designation change is already in progress.');
  pendingToolheadDesignations.add(key);
  try {
    if(['u1-filament','creator5-filament','bambu-filament','bambu-ams-filament'].includes(mode)){
      const material=String(data.material||'').trim();
      let color='';
      let colorFamily='';
      if(mode==='u1-filament'){
        const toolState=u1FilamentConfigEditState(printer,tool);
        if(!toolState.enabled)throw new Error(toolState.message);
        colorFamily=String(data.colorFamily||'').trim().toLowerCase();
        const colorOption=filamentColorFamilyOption(colorFamily);
        if(!material || !colorOption)throw new Error('Choose a filament type and colour family.');
        if(!CONTROLLER_FILAMENT_TYPES.some((item)=>item.toLowerCase()===material.toLowerCase()))
          throw new Error('Choose a supported filament type.');
        color=colorOption.representative;
      } else if(mode==='bambu-filament'||mode==='bambu-ams-filament'){
        const amsSource=mode==='bambu-ams-filament'
          ? printer.status?.materialSources?.find((s)=>s.kind==='ams'&&s.protocolIndex===toolIndex)
          : null;
        const editState=mode==='bambu-ams-filament'
          ? bambuAmsFilamentEditState(printer,amsSource) : bambuExternalFilamentEditState(printer);
        if(!editState.enabled)throw new Error(editState.message);
        color=normalizeColor(data.color);
        if(!BAMBU_EXTERNAL_FILAMENT_TYPES.includes(material))
          throw new Error('Choose a supported Bambu external-spool filament type.');
        if(!color || !bambuExternalFilamentPalette(amsSource ||
          (printer.status?.materialSources||[]).find((item)=>item.kind==='external')
        ).some((item)=>item.value===color))throw new Error('Choose a filament colour.');
      } else {
        if(String(printer.status?.status||'').toLowerCase()!=='idle')
          throw new Error('Filament can only be set when Creator 5 is idle.');
        color=normalizeColor(data.color);
        if(!creator5FilamentMaterialOptions(printer).includes(material))
          throw new Error('Choose a Creator 5 filament type from the list.');
        if(!creator5FilamentColorOptions(printer).some((item)=>item.hex===color))
          throw new Error('Choose a Creator 5 filament colour from the list.');
      }
      const result=await api(`/api/printers/${encodeURIComponent(printerId)}/filament-config`,{
        method:'POST',body:JSON.stringify({
          toolIndex:mode==='bambu-ams-filament'?0:toolIndex,material,color,
          ...(mode==='bambu-ams-filament'
            ? {amsUnitIndex:Math.floor(toolIndex/4),amsSlotIndex:toolIndex%4} : {})
        })
      });
      if(mode==='bambu-filament')applyBambuExternalFilamentResult(printer,result);
      if(mode==='bambu-ams-filament')applyBambuAmsFilamentResult(printer,result);
      if(tool?.filament && mode!=='bambu-filament' && mode!=='bambu-ams-filament'){
        const filament=tool.filament;
        filament.material=result.material;
        filament.color=result.color;
        filament.metadataAvailable=true;
        if(mode==='u1-filament'){
          filament.materialVariant=result.subtype;filament.vendor=result.vendor;
          filament.colorFamily=colorFamily;
          filament.materialSource='manual';filament.manuallyAssigned=true;
          filament.officialFilament=false;
        } else {
          filament.materialSource='printer';filament.colorSource='printer';
          filament.colorFamily=filamentColorFamilyFromHex(result.color);
          filament.colorFamilySource=filament.colorFamily?'printer':null;
          filament.manuallyAssigned=false;
        }
      }
    } else if(mode==='prusa-filament'||mode==='controller-filament'){
      const material=String(data.material||'').trim();
      const colorFamily=String(data.colorFamily||'').trim().toLowerCase();
      const colorOption=filamentColorFamilyOption(colorFamily);
      if(!material || !colorOption)throw new Error('Choose a filament type and colour family.');
      if(mode==='prusa-filament'){
        const result=await api(`/api/printers/${encodeURIComponent(printerId)}/tool-material-designation`,{
          method:'POST',body:JSON.stringify({
            toolIndex,material,colorFamily,color:colorOption.representative
          })
        });
        const designation=result.designation||{};
        if(tool?.filament){
          const filament=tool.filament;
          filament.material=designation.material||filament.reportedMaterial||null;
          filament.materialSource=designation.material?'manual':(filament.reportedMaterial?'printer':null);
          filament.color=designation.color||filament.reportedColor||null;
          filament.colorSource=designation.color?'manual':(filament.reportedColor?'printer':null);
          filament.colorFamily=designation.colorFamily||filament.reportedColorFamily||null;
          filament.colorFamilySource=designation.colorFamily?'manual':(filament.reportedColorFamily?'printer':null);
          filament.manuallyAssigned=Boolean(designation.material||designation.color||designation.colorFamily);
          filament.metadataAvailable=Boolean(filament.material||filament.color||filament.colorFamily);
        }
      } else {
        const result=await api(`/api/printers/${encodeURIComponent(printerId)}/material-designation`,{
          method:'POST',body:JSON.stringify({material,colorFamily,color:null})
        });
        printer.materialDesignation=material;
        printer.materialColorFamilyDesignation=result.materialColorFamilyDesignation||colorFamily;
        printer.materialColorDesignation=null;
        const filament=printer.status?.tools?.[0]?.filament;
        if(filament){
          if(!filament.reportedMaterial&&filament.materialSource==='printer')
            filament.reportedMaterial=filament.material||null;
          if(!filament.reportedColor&&filament.colorSource==='printer')
            filament.reportedColor=filament.color||null;
          filament.material=material;filament.materialSource='manual';
          filament.colorFamily=printer.materialColorFamilyDesignation;
          filament.colorFamilySource='manual';
          filament.color=null;filament.colorSource=null;
          filament.manuallyAssigned=true;filament.metadataAvailable=true;
        }
      }
    } else if(mode==='tool-nozzle'||mode==='controller-nozzle'){
      const diameter=Number(data.nozzleDiameter);
      if(operation!=='clear' && !printerNozzleDiameterOptions(printer).some(
        (size)=>Math.abs(size-diameter)<0.0001))
        throw new Error('Choose a nozzle size from the list.');
      if(mode==='tool-nozzle'){
        if(operation==='clear'){
          await api(`/api/printers/${encodeURIComponent(printerId)}/tool-nozzle-designation?toolIndex=${toolIndex}`,{
            method:'DELETE'
          });
          const reported=Number(tool?.reportedNozzleDiameter);
          if(tool){
            tool.nozzleDiameter=Number.isFinite(reported)&&reported>0?reported:null;
            tool.nozzleDiameterSource=tool.nozzleDiameter?'printer':null;
            tool.nozzleManuallyAssigned=false;
          }
        } else {
          const result=await api(`/api/printers/${encodeURIComponent(printerId)}/tool-nozzle-designation`,{
            method:'POST',body:JSON.stringify({toolIndex,nozzleDiameter:diameter})
          });
          if(tool){
            tool.nozzleDiameter=Number(result.designation?.nozzleDiameter||diameter);
            tool.nozzleDiameterSource='manual';tool.nozzleManuallyAssigned=true;
          }
        }
      } else if(operation==='clear'){
        await api(`/api/printers/${encodeURIComponent(printerId)}/nozzle-designation`,{
          method:'DELETE'
        });
        printer.nozzleDiameterDesignation=null;
        const reported=Number(tool?.reportedNozzleDiameter);
        if(tool){
          tool.nozzleDiameter=Number.isFinite(reported)&&reported>0?reported:null;
          tool.nozzleDiameterSource=tool.nozzleDiameter?'printer':null;
          tool.nozzleManuallyAssigned=false;
        }
      } else {
        const result=await api(`/api/printers/${encodeURIComponent(printerId)}/nozzle-designation`,{
          method:'POST',body:JSON.stringify({nozzleDiameter:diameter})
        });
        printer.nozzleDiameterDesignation=result.nozzleDiameterDesignation;
        if(tool){
          if(!Number.isFinite(Number(tool.reportedNozzleDiameter))
            &&tool.nozzleDiameterSource==='printer'
            &&Number.isFinite(Number(tool.nozzleDiameter)))
            tool.reportedNozzleDiameter=Number(tool.nozzleDiameter);
          tool.nozzleDiameter=result.nozzleDiameterDesignation;
          tool.nozzleDiameterSource='manual';tool.nozzleManuallyAssigned=true;
        }
      }
    } else throw new Error('Unsupported toolhead designation.');
    if(!printerDialog.open || currentPrinterId!==printerId)throw new Error('Printer details were closed during the update.');
    updateOpenPrinterTelemetry();
    const saved=printerToolheadControlState(printer)
      .find((item)=>item.mode===mode&&item.toolIndex===toolIndex);
    return saved?.values||{};
  } finally {
    pendingToolheadDesignations.delete(key);
  }
}

window.addEventListener('pfc:printer-detail-action', (event) => {
  const action = event?.detail || {};
  if (action.type === 'close') {
    if (printerDialog.open) printerDialog.close();
    return;
  }
  if (action.type === 'tab') {
    activatePrinterDetailTab(action.value);
    return;
  }
  if (action.type === 'toolhead-designation') {
    performToolheadDesignation(action).then(
      (saved)=>action.resolve?.(saved),(failure)=>action.reject?.(failure)
    );
    return;
  }
  if (action.type === 'rename') {
    const targetId = String(action.printerId || '');
    const printer = fleet.find((item) => item.id === targetId);
    const nextName = String(action.value || '').trim();
    if (!printer || !printerDialog.open || currentPrinterId !== targetId || printer.licenseActive === false) {
      action.reject?.(new Error('Printer details are no longer active or are read-only.'));
      return;
    }
    if (!nextName || nextName.length > 80) {
      action.reject?.(new Error('Enter a printer name of up to 80 characters.'));
      return;
    }
    if (nextName === printer.name) {
      action.resolve?.(printer.name);
      return;
    }
    (async () => {
      try {
        const result = await api(`/api/printers/${encodeURIComponent(targetId)}/name`, {
          method:'PUT',body:JSON.stringify({name:nextName})
        });
        if (!result.printer?.name) throw new Error('Printer rename response did not include the saved name.');
        // Do not apply a response to a different printer if the dialog has
        // closed or switched while the network request was outstanding.
        if (!printerDialog.open || currentPrinterId !== targetId) {
          action.reject?.(new Error('Printer details were closed during the rename.'));
          return;
        }
        printer.name = result.printer.name;
        publishPrinterDetailState(printer);
        renderSummary();
        applyDashboardFilter();
        action.resolve?.(printer.name);
      } catch (error) {
        action.reject?.(error);
      }
    })();
  }
});

printerDetail.addEventListener('click', (event) => {
  const maintenanceShortcut = event.target.closest('[data-maintenance-open-printer]');
  if (!maintenanceShortcut) return;
  const printerId = maintenanceShortcut.dataset.maintenanceOpenPrinter;
  if (!printerId) return;
  if (printerDialog.open) printerDialog.close();
  navigateController('/maintenance');
  window.dispatchEvent(new CustomEvent('pfc:open-maintenance', {
    detail:{ printerId }
  }));
});

printerDialog.addEventListener('close', () => {
  currentPrinterId = null;
  printerOpenRequestId += 1;
  window.__PFC_PRINTER_DETAIL_STATE__ = null;
  // Removing the live image closes this browser's proxy subscription. The
  // backend keeps a shared upstream stream only while another viewer needs it.
  printerDetail.innerHTML = '';
});
window.addEventListener('beforeunload', () => eventSource?.close());
initControllerUpdates(api);

await loadAdapters();
await loadInitialFleet();
void loadDashboardHistory();
setInterval(loadDashboardHistory, FLEET_HISTORY_INTERVAL);
await loadPrinterGroups().catch((error) => console.error('Could not load printer groups', error));
await refreshPrintLibrary().catch((error) => console.error('Could not load Print Library', error));
connectLiveUpdates();

let libraryOwnerEditing=null;
const libraryOwnerDialog=document.querySelector('#libraryOwnerDialog');
const libraryOwnerForm=document.querySelector('#libraryOwnerForm');
document.querySelector('#libraryOwnerSelectedBtn')?.addEventListener('click',async()=>{
  if(document.body.dataset.authRole!=='administrator')return;
  const file=selectedLibraryFile();if(!file)return;
  libraryOwnerEditing=file;
  document.querySelector('#libraryOwnerFile').textContent=file.fileName+' · Current quota owner: '+(file.quotaOwner?.label||'Unknown / legacy');
  const target=document.querySelector('#libraryOwnerTarget');
  target.innerHTML='<option value="">Select account</option>'+(libraryState.ownershipAccounts||[]).map(account=>'<option value="'+escapeHtml(account.id)+'">'+escapeHtml(account.label)+'</option>').join('');
  target.value=file.ownerId||'';
  document.querySelector('#libraryOwnerConfirm').checked=false;
  document.querySelector('#libraryOwnerError').textContent='';
  const history=document.querySelector('#libraryOwnerHistory');history.textContent='Loading ownership history…';
  libraryOwnerDialog.showModal();
  try{
    const result=await api('/api/library/'+encodeURIComponent(file.id)+'/ownership');
    if(!libraryOwnerDialog.open||libraryOwnerEditing?.id!==file.id)return;
    const label=id=>!id||id==='local'?'Unknown / legacy':libraryState.storage?.accounts?.find(account=>account.id===id)?.label||'Deleted account';
    history.replaceChildren();
    for(const entry of result.history||[]){const row=document.createElement('p');row.textContent=formatLastSeen(entry.at)+' · '+label(entry.from)+' → '+label(entry.to)+' · Changed by '+label(entry.actorId);history.append(row);}
    if(!history.childNodes.length)history.textContent='No ownership changes recorded.';
  }catch(error){history.textContent=error.message;}
});
document.querySelector('#libraryOwnerCancel')?.addEventListener('click',()=>{if(!libraryOwnerForm.dataset.busy)libraryOwnerDialog.close();});
libraryOwnerDialog?.addEventListener('cancel',event=>{if(libraryOwnerForm.dataset.busy)event.preventDefault();});
libraryOwnerForm?.addEventListener('submit',async event=>{
  event.preventDefault();if(!libraryOwnerEditing||libraryOwnerForm.dataset.busy)return;
  const ownerId=document.querySelector('#libraryOwnerTarget').value;
  if(!document.querySelector('#libraryOwnerConfirm').checked||!ownerId)return;
  libraryOwnerForm.dataset.busy='true';libraryOwnerForm.setAttribute('aria-busy','true');
  for(const element of libraryOwnerForm.querySelectorAll('input,select,button'))element.disabled=true;
  try{
    await api('/api/library/'+encodeURIComponent(libraryOwnerEditing.id)+'/ownership',{method:'PUT',body:JSON.stringify({ownerId})});
    libraryOwnerDialog.close();
    try{await refreshPrintLibrary();}catch(error){
      if(libraryError){libraryError.textContent='Quota owner saved, but the library could not refresh: '+error.message;libraryError.classList.remove('hidden');}
      return;
    }
    if(libraryStatus)libraryStatus.textContent='Quota owner saved. The original uploader is unchanged.';
  }catch(error){document.querySelector('#libraryOwnerError').textContent=error.message;}
  finally{delete libraryOwnerForm.dataset.busy;libraryOwnerForm.removeAttribute('aria-busy');for(const element of libraryOwnerForm.querySelectorAll('input,select,button'))element.disabled=false;}
});
