import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";

import { Chart } from "@/components/a2ui/Chart";
import { Checklist } from "@/components/a2ui/Checklist";
import { Callout } from "@/components/a2ui/Callout";
import { DataTable } from "@/components/a2ui/DataTable";
import { MetricCard } from "@/components/a2ui/MetricCard";
import { Quiz } from "@/components/a2ui/Quiz";
import { Sources } from "@/components/a2ui/Sources";
import { Timeline } from "@/components/a2ui/Timeline";
import {
  ALLOWED_BASIC_COMPONENTS,
  ALLOWED_BASIC_FUNCTIONS,
  ELPIS_CATALOG_ID,
  ELPIS_CATALOG_INSTRUCTIONS,
} from "./apis";

export const elpisCatalog = basicCatalog.derive({
  catalogId: ELPIS_CATALOG_ID,
  components: [
    ...ALLOWED_BASIC_COMPONENTS,
    MetricCard,
    Chart,
    DataTable,
    Quiz,
    Checklist,
    Timeline,
    Callout,
    Sources,
  ],
  functions: [...ALLOWED_BASIC_FUNCTIONS],
  instructions: ELPIS_CATALOG_INSTRUCTIONS,
});

export { ELPIS_CATALOG_ID };
