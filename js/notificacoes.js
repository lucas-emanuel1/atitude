const notif = document.getElementById('notif');
const notifTexto = document.getElementById('notifTexto');
const notifBtn = document.getElementById('notifBtn');

const ehIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const instalado =
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const suportaPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const CHAVE_DESATIVADA = 'notificacoes_desativadas';

let modo = 'ativar';

function base64ParaUint8(base64) {
  const preenchimento = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + preenchimento).replace(/-/g, '+').replace(/_/g, '/');
  const bruto = atob(b64);
  return Uint8Array.from(bruto, (c) => c.charCodeAt(0));
}

async function assinaturaAtual() {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

async function salvarAssinatura(sub) {
  const json = sub.toJSON();
  const { data } = await db.auth.getSession();
  const usuario = data.session && data.session.user;
  if (!usuario) throw new Error('Sem login ativo.');

  const { error } = await db.from('push_assinaturas').upsert(
    {
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
      user_id: usuario.id,
    },
    { onConflict: 'endpoint' }
  );
  if (error) throw error;
}

async function ativar() {
  const permissao = await Notification.requestPermission();
  if (permissao !== 'granted') return false;

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();

  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64ParaUint8(VAPID_PUBLIC_KEY),
    });
  }

  await salvarAssinatura(sub);
  localStorage.removeItem(CHAVE_DESATIVADA);
  return true;
}

async function desativar() {
  const sub = await assinaturaAtual();
  if (sub) {
    await db.from('push_assinaturas').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  }
  localStorage.setItem(CHAVE_DESATIVADA, '1');
}

async function atualizarTela() {
  notif.hidden = false;
  notifBtn.hidden = false;
  notifBtn.disabled = false;
  notifBtn.classList.remove('secundario');

  if (ehIOS && !instalado) {
    notifTexto.textContent =
      'Para receber avisos de aula no iPhone: toque em Compartilhar, escolha "Adicionar à Tela de Início" e abra o sistema pelo ícone criado.';
    notifBtn.hidden = true;
    return;
  }

  if (!suportaPush) {
    notifTexto.textContent = 'Este navegador não suporta notificações.';
    notifBtn.hidden = true;
    return;
  }

  if (Notification.permission === 'denied') {
    notifTexto.textContent =
      'As notificações estão bloqueadas. Libere nas configurações do navegador ou do aparelho.';
    notifBtn.hidden = true;
    return;
  }

  const sub = await assinaturaAtual();
  const ativa = sub && Notification.permission === 'granted' && !localStorage.getItem(CHAVE_DESATIVADA);

  if (ativa) {
    modo = 'desativar';
    notifTexto.textContent = 'Avisos de aula ativos neste aparelho.';
    notifBtn.textContent = 'Desativar avisos';
    notifBtn.classList.add('secundario');
  } else {
    modo = 'ativar';
    notifTexto.textContent = 'Receba um aviso 30 minutos antes de cada aula.';
    notifBtn.textContent = 'Ativar notificações';
  }
}

notifBtn.addEventListener('click', async () => {
  notifBtn.disabled = true;

  try {
    if (modo === 'ativar') {
      const ok = await ativar();
      if (!ok) alert('A permissão para notificações não foi concedida.');
    } else {
      await desativar();
    }
  } catch (erro) {
    console.error(erro);
    alert('Não foi possível alterar as notificações. Tente novamente.');
  }

  atualizarTela();
});

(async function iniciar() {
  if (suportaPush) {
    try {
      await navigator.serviceWorker.register('sw.js');
    } catch (erro) {
      console.error('Service worker:', erro);
    }

    // depois de sair e entrar de novo, reativa sozinho (a permissão já foi dada)
    const podeReativar =
      Notification.permission === 'granted' &&
      !localStorage.getItem(CHAVE_DESATIVADA) &&
      !(ehIOS && !instalado);

    if (podeReativar) {
      try {
        await ativar();
      } catch (erro) {
        console.error(erro);
      }
    }
  }

  atualizarTela();
})();