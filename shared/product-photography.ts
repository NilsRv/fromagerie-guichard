export const productPhotography: Record<
  string,
  { name: string; label: string }[]
> = {
  plateau: [
    {
      name: "product-plateaux-composition-v1.webp",
      label: "Un plateau de fromages prédécoupés, prêt à partager",
    },
    {
      name: "product-plateaux-detail-v1.webp",
      label: "Détail des rosettes, du chèvre cendré et des fromages affinés",
    },
    {
      name: "product-plateaux-table-v1.webp",
      label: "Un plateau de fromages à table, accompagné de pain de campagne",
    },
  ],
  raclette: [
    {
      name: "product-raclettes-selection-v1.webp",
      label: "Une sélection de fromages à raclette tranchés avant cuisson",
    },
    {
      name: "product-raclettes-fonte-v1.webp",
      label: "Le fromage à raclette fondu versé sur une pomme de terre",
    },
    {
      name: "product-raclettes-table-v1.webp",
      label:
        "Une raclette servie à table avec pommes de terre, cornichons et charcuterie",
    },
  ],
  fondue: [
    {
      name: "product-fondues-preparation-v1.webp",
      label: "Un mélange de fromages râpés pour préparer la fondue",
    },
    {
      name: "product-fondues-caquelon-v1.webp",
      label: "Un morceau de pain enrobé de fondue au-dessus du caquelon",
    },
    {
      name: "product-fondues-partage-v1.webp",
      label:
        "Un caquelon de fondue et du pain sur une table dressée pour partager",
    },
  ],
};

export const productPhotoNames = (id: string) =>
  productPhotography[id]?.map((photo) => photo.name);

export const productPhotoLabel = (name: string, fallback: string) =>
  Object.values(productPhotography)
    .flat()
    .find((photo) => photo.name === name)?.label ?? fallback;
