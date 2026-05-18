/** Remove resíduos de backdrop/modal do Bootstrap (evita “tela azul” após fechar painéis). */
export function stripBootstrapModalArtifacts() {
  document.querySelectorAll('.modal-backdrop').forEach((el) => el.remove());
  document.body.classList.remove('modal-open');
  document.body.style.removeProperty('overflow');
  document.body.style.removeProperty('padding-right');
  try {
    (document.activeElement as HTMLElement | null)?.blur?.();
  } catch {
    /* noop */
  }
}

/**
 * Fecha o modal de forma compatível com Bootstrap 5: só limpa backdrop/body **depois** do evento
 * `hidden.bs.modal` (limpar antes do fim da animação deixa `modal-open`/backdrop presos).
 */
export function hideBootstrapModalAndCleanup(modalEl: HTMLElement | null, onFullyHidden?: () => void): void {
  if (!modalEl) {
    stripBootstrapModalArtifacts();
    onFullyHidden?.();
    return;
  }

  const bs = (window as any).bootstrap?.Modal;
  if (!bs) {
    stripBootstrapModalArtifacts();
    onFullyHidden?.();
    return;
  }

  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    modalEl.removeEventListener('hidden.bs.modal', onHidden);
    stripBootstrapModalArtifacts();
    onFullyHidden?.();
  };

  const onHidden = () => finish();

  modalEl.addEventListener('hidden.bs.modal', onHidden);
  window.setTimeout(() => {
    if (!done) finish();
  }, 600);

  try {
    const inst = bs.getInstance(modalEl) ?? bs.getOrCreateInstance(modalEl);
    inst.hide();
  } catch {
    finish();
  }
}
