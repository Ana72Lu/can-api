import { getPackageForDownload, listInstallablePackages } from '../services/gamePackageService.js';

export async function getLibraryPackages(req, res) {
  res.json({ data: await listInstallablePackages(req.userId) });
}

// O res.download envia o tamanho e aceita Range, então um download
// interrompido pode continuar de onde parou.
export async function downloadLibraryPackage(req, res, next) {
  const { fileName, filePath } = await getPackageForDownload(req.userId, req.params.gameId);
  res.download(filePath, fileName, (error) => {
    // Se a pessoa cancelar no meio, a resposta já começou e não há o que avisar.
    if (error && !res.headersSent) next(error);
  });
}
