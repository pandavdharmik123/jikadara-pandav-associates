import PanPdfPreview from '../PanPdfPreview';
import {
  NON_CREAMY_LAYER_FORM_PAGES,
  NON_CREAMY_LAYER_PAGE,
  NON_CREAMY_LAYER_TEMPLATE_URL,
} from '../../constants/nonCreamyLayerLayout';
import { buildNonCreamyLayerOverlays } from '../../utils/nonCreamyLayerOverlay';

export default function NonCreamyLayerPDFPreview({
  data,
  previewPages = NON_CREAMY_LAYER_FORM_PAGES,
}) {
  return (
    <PanPdfPreview
      data={data}
      previewPages={previewPages}
      templateUrl={NON_CREAMY_LAYER_TEMPLATE_URL}
      buildOverlays={buildNonCreamyLayerOverlays}
      pageSize={NON_CREAMY_LAYER_PAGE}
      templateLabel="Non-Creamy Layer"
    />
  );
}
