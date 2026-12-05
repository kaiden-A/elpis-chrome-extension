import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";

import {
  ALLOWED_BASIC_COMPONENTS,
  ALLOWED_BASIC_FUNCTIONS,
  CUSTOM_COMPONENT_APIS,
  ELPIS_CATALOG_ID,
  ELPIS_CATALOG_INSTRUCTIONS,
} from "./apis";

/**
 * The schema-only catalog used by the export script and the server.
 *
 * It must stay in lockstep with `catalog.ts`. The custom components there are
 * React implementations; here they are their plain API definitions, which is
 * all the JSON catalog needs.
 */
export const elpisCatalogSchema = basicCatalog.derive({
  catalogId: ELPIS_CATALOG_ID,
  components: [...ALLOWED_BASIC_COMPONENTS, ...CUSTOM_COMPONENT_APIS],
  functions: [...ALLOWED_BASIC_FUNCTIONS],
  instructions: ELPIS_CATALOG_INSTRUCTIONS,
});
