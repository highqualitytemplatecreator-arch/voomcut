import Foundation
import Capacitor
import Photos
import UIKit

@objc(VoomcutMediaLibraryPlugin)
public class VoomcutMediaLibraryPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VoomcutMediaLibraryPlugin"
    public let jsName = "VoomcutMediaLibrary"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "requestPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getMediaList", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resolveMediaFile", returnType: CAPPluginReturnPromise)
    ]

    private func currentAuthorizationGranted() -> Bool {
        if #available(iOS 14, *) {
            let status = PHPhotoLibrary.authorizationStatus(for: .readWrite)
            return status == .authorized || status == .limited
        } else {
            return PHPhotoLibrary.authorizationStatus() == .authorized
        }
    }

    @objc func requestPermissions(_ call: CAPPluginCall) {
        if currentAuthorizationGranted() {
            call.resolve(["granted": true, "status": "granted"])
            return
        }

        if #available(iOS 14, *) {
            PHPhotoLibrary.requestAuthorization(for: .readWrite) { status in
                let ok = status == .authorized || status == .limited
                var res: [String: Any] = [
                    "granted": ok,
                    "status": ok ? "granted" : "denied"
                ]
                if !ok {
                    res["message"] = "Allow Photos access for VoomCut in your device Settings."
                }
                call.resolve(res)
            }
        } else {
            PHPhotoLibrary.requestAuthorization { status in
                let ok = status == .authorized
                var res: [String: Any] = [
                    "granted": ok,
                    "status": ok ? "granted" : "denied"
                ]
                if !ok {
                    res["message"] = "Allow Photos access for VoomCut in your device Settings."
                }
                call.resolve(res)
            }
        }
    }

    @objc func getMediaList(_ call: CAPPluginCall) {
        guard currentAuthorizationGranted() else {
            call.resolve(["items": [], "hasMore": false])
            return
        }

        let kind = call.getString("kind") ?? "all"
        let limit = min(240, max(12, call.getInt("limit") ?? 120))

        DispatchQueue.global(qos: .userInitiated).async {
            let fetchOptions = PHFetchOptions()
            fetchOptions.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: false)]
            fetchOptions.fetchLimit = limit

            if kind == "video" {
                fetchOptions.predicate = NSPredicate(format: "mediaType == %d", PHAssetMediaType.video.rawValue)
            } else if kind == "image" {
                fetchOptions.predicate = NSPredicate(format: "mediaType == %d", PHAssetMediaType.image.rawValue)
            } else {
                fetchOptions.predicate = NSPredicate(
                    format: "mediaType == %d OR mediaType == %d",
                    PHAssetMediaType.video.rawValue,
                    PHAssetMediaType.image.rawValue
                )
            }

            let assets = PHAsset.fetchAssets(with: fetchOptions)
            let imageManager = PHImageManager.default()
            let requestOptions = PHImageRequestOptions()
            requestOptions.isSynchronous = true
            requestOptions.deliveryMode = .opportunistic
            requestOptions.isNetworkAccessAllowed = true

            var items: [[String: Any]] = []
            let targetSize = CGSize(width: 280, height: 280)

            assets.enumerateObjects { asset, _, _ in
                let isVideo = asset.mediaType == .video
                var thumbDataUrl: String?
                imageManager.requestImage(
                    for: asset,
                    targetSize: targetSize,
                    contentMode: .aspectFill,
                    options: requestOptions
                ) { image, _ in
                    if let img = image, let data = img.jpegData(compressionQuality: 0.74) {
                        thumbDataUrl = "data:image/jpeg;base64," + data.base64EncodedString()
                    }
                }

                let resources = PHAssetResource.assetResources(for: asset)
                let filename = resources.first?.originalFilename ?? (isVideo ? "clip.mp4" : "photo.jpg")
                let timestampMs = Int64((asset.creationDate?.timeIntervalSince1970 ?? Date().timeIntervalSince1970) * 1000)

                var obj: [String: Any] = [
                    "id": asset.localIdentifier,
                    "name": filename,
                    "kind": isVideo ? "video" : "image",
                    "duration": isVideo ? max(0.5, asset.duration) : 5.0,
                    "timestamp": timestampMs,
                    "width": asset.pixelWidth,
                    "height": asset.pixelHeight,
                    "mimeType": isVideo ? "video/mp4" : "image/jpeg",
                    "uri": "ph://" + asset.localIdentifier
                ]
                if let thumb = thumbDataUrl {
                    obj["thumbDataUrl"] = thumb
                }
                items.append(obj)
            }

            call.resolve([
                "items": items,
                "total": items.count,
                "hasMore": false
            ])
        }
    }

    @objc func resolveMediaFile(_ call: CAPPluginCall) {
        guard let uri = call.getString("uri"), uri.hasPrefix("ph://") else {
            call.reject("Missing media URI.")
            return
        }

        let localId = String(uri.dropFirst(5))
        let assets = PHAsset.fetchAssets(withLocalIdentifiers: [localId], options: nil)
        guard let asset = assets.firstObject else {
            call.reject("Unable to locate selected media.")
            return
        }

        let resources = PHAssetResource.assetResources(for: asset)
        guard let resource = resources.first else {
            call.reject("Unable to read selected media.")
            return
        }

        let safeName = resource.originalFilename.replacingOccurrences(of: "[^a-zA-Z0-9._-]", with: "_", options: .regularExpression)
        let tempDir = FileManager.default.temporaryDirectory.appendingPathComponent("voomcut_picker", isDirectory: true)
        try? FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
        let destUrl = tempDir.appendingPathComponent("\(Int64(Date().timeIntervalSince1970 * 1000))_\(safeName)")

        let writeOptions = PHAssetResourceRequestOptions()
        writeOptions.isNetworkAccessAllowed = true

        PHAssetResourceManager.default().writeData(for: resource, toFile: destUrl, options: writeOptions) { error in
            if error != nil {
                call.reject("Unable to prepare selected media.")
                return
            }
            call.resolve([
                "filePath": destUrl.path,
                "name": resource.originalFilename,
                "mimeType": asset.mediaType == .video ? "video/mp4" : "image/jpeg"
            ])
        }
    }
}
