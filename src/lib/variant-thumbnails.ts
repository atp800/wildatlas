interface VariantThumbnailActions {
  preview: (imageId: string) => void;
  restore: () => void;
  select: (variantId: string, imageId: string) => void;
}

export function bindVariantThumbnails(container: ParentNode, actions: VariantThumbnailActions) {
  const buttons = container.querySelectorAll<HTMLButtonElement>('.variant-thumbnail');

  buttons.forEach(button => {
    const { variantId, imageId } = button.dataset;
    if (!variantId || !imageId) return;

    button.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') actions.preview(imageId);
    });
    button.addEventListener('pointerleave', event => {
      if (event.pointerType === 'mouse') actions.restore();
    });
    button.addEventListener('click', () => actions.select(variantId, imageId));
  });

  return (selectedId: string) => {
    buttons.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.variantId === selectedId));
    });
  };
}
