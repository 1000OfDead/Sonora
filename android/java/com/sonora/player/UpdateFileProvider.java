package com.sonora.player;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Lightweight, zero-dependency FileProvider strictly scoped to Sonora's temporary OTA update APK directory.
 * Prevents FileUriExposedException on Android 8–14 (API 26–34) when launching PackageInstaller.
 */
public class UpdateFileProvider extends ContentProvider {

    public static final String AUTHORITY = "com.sonora.player.updateprovider";
    private static final String APK_MIME = "application/vnd.android.package-archive";

    public static Uri buildUriForApk(File apkFile) {
        return new Uri.Builder()
                .scheme("content")
                .authority(AUTHORITY)
                .appendPath("apk")
                .appendPath(apkFile.getName())
                .build();
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    private File resolveSafeApkFile(Uri uri) throws FileNotFoundException {
        Context ctx = getContext();
        if (ctx == null || uri == null) {
            throw new FileNotFoundException("Invalid context or URI");
        }
        String fileName = uri.getLastPathSegment();
        if (fileName == null || !fileName.endsWith(".apk") || fileName.contains("/") || fileName.contains("..")) {
            throw new FileNotFoundException("Invalid APK filename");
        }
        try {
            for (File dir : AppUpdateManager.getCandidateUpdateDirs(ctx)) {
                if (dir == null || !dir.exists()) continue;
                File candidate = new File(dir, fileName);
                String dirCanon = dir.getCanonicalPath();
                String fileCanon = candidate.getCanonicalPath();
                if ((fileCanon.startsWith(dirCanon + File.separator)) && candidate.isFile() && candidate.exists()) {
                    return candidate;
                }
            }
        } catch (Exception e) {
            throw new FileNotFoundException("Failed to resolve APK path");
        }
        throw new FileNotFoundException("Update APK not found");
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        try {
            File file = resolveSafeApkFile(uri);
            String[] cols = (projection != null && projection.length > 0)
                    ? projection
                    : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
            String[] cleanCols = new String[cols.length];
            Object[] row = new Object[cols.length];
            int count = 0;
            for (String col : cols) {
                if (OpenableColumns.DISPLAY_NAME.equals(col)) {
                    cleanCols[count] = OpenableColumns.DISPLAY_NAME;
                    row[count++] = file.getName();
                } else if (OpenableColumns.SIZE.equals(col)) {
                    cleanCols[count] = OpenableColumns.SIZE;
                    row[count++] = file.length();
                }
            }
            String[] finalCols = new String[count];
            Object[] finalRow = new Object[count];
            System.arraycopy(cleanCols, 0, finalCols, 0, count);
            System.arraycopy(row, 0, finalRow, 0, count);
            MatrixCursor cursor = new MatrixCursor(finalCols, 1);
            cursor.addRow(finalRow);
            return cursor;
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    public String getType(Uri uri) {
        return APK_MIME;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File file = resolveSafeApkFile(uri);
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException("Read-only provider");
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }
}
