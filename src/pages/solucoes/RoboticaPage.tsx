import { useTranslation } from "react-i18next";
import photoPudo from "../../public/photos/pudu.png";
import ProductPage from "./ProductPage";

export default function RoboticaPage() {
  const { t } = useTranslation("solutions");
  const { t: tc } = useTranslation("common");

  const heroTags = t("robotics.hero.tags", {
    returnObjects: true,
  }) as [string, string, string];
  const contexts = t("robotics.contexts.items", {
    returnObjects: true,
  }) as Array<{
    icon: string;
    title: string;
    desc: string;
  }>;
  const benefits = t("robotics.benefits.items", {
    returnObjects: true,
  }) as string[];

  return (
    <ProductPage
      product={{
        name: "Pudu Robotics",
        category: heroTags[0],
        heroTags,
        tagline: t("robotics.hero.tagline"),
        description: t("robotics.hero.desc"),
        heroImage: photoPudo,
        heroImageAlt: "Pudu Robotics service robot",
        features: benefits,
        featuresLabel: t("robotics.benefits.badge"),
        featuresTitle: t("robotics.benefits.title"),
        applications: contexts.map((context) => ({
          icon: context.icon,
          title: context.title,
          description: context.desc,
        })),
        applicationsLabel: t("robotics.contexts.badge"),
        sectorsTitle: t("robotics.contexts.title"),
        accentColor: "#005FA8",
        breadcrumb: [
          { label: tc("breadcrumb.solutions"), path: "/solucoes" },
          { label: tc("breadcrumb.robotics"), path: "/solucoes/robotica" },
        ],
        leadForm: "robotics",
        leadFormSource: "robotics",
        secondaryCta: tc("cta.learnMore"),
        ctaTitle: t("robotics.cta.title"),
        ctaDesc: t("robotics.cta.desc"),
      }}
    />
  );
}
