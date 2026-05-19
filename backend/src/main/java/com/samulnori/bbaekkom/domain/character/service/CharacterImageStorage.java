package com.samulnori.bbaekkom.domain.character.service;

import com.amazonaws.services.s3.AmazonS3;
import com.amazonaws.services.s3.model.ObjectMetadata;
import com.amazonaws.services.s3.model.PutObjectRequest;
import com.amazonaws.services.s3.model.S3Object;
import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class CharacterImageStorage {

    private static final String DEFAULT_IMAGE_CONTENT_TYPE = "image/png";

    private final AmazonS3 amazonS3;

    @Value("${cloud.aws.s3.bucket}")
    private String bucket;

    public String uploadImageBytes(String objectKey, byte[] imageBytes, String contentType) {
        try {
            ObjectMetadata objectMetadata = new ObjectMetadata();
            objectMetadata.setContentLength(imageBytes.length);
            objectMetadata.setContentType(resolveContentType(contentType));

            amazonS3.putObject(new PutObjectRequest(
                    bucket,
                    objectKey,
                    new ByteArrayInputStream(imageBytes),
                    objectMetadata));

            return amazonS3.getUrl(bucket, objectKey).toString();
        } catch (RuntimeException e) {
            throw new BbaekkomException(ErrorCode.CHARACTER_IMAGE_STORAGE_FAILED);
        }
    }

    public byte[] downloadImageByUrl(String imageUrl) {
        return downloadImageByKey(extractObjectKey(imageUrl));
    }

    public void deleteQuietly(String objectKey) {
        try {
            amazonS3.deleteObject(bucket, objectKey);
        } catch (RuntimeException e) {
            log.warn("Failed to delete character image - objectKey: {}", objectKey, e);
        }
    }

    private byte[] downloadImageByKey(String objectKey) {
        try (S3Object s3Object = amazonS3.getObject(bucket, objectKey)) {
            return s3Object.getObjectContent().readAllBytes();
        } catch (IOException | RuntimeException e) {
            throw new BbaekkomException(ErrorCode.CHARACTER_IMAGE_STORAGE_FAILED);
        }
    }

    private String extractObjectKey(String imageUrl) {
        try {
            String path = URI.create(imageUrl).getPath();
            if (path == null || path.isBlank()) {
                throw new BbaekkomException(ErrorCode.CHARACTER_IMAGE_STORAGE_FAILED);
            }
            return URLDecoder.decode(path.replaceFirst("^/+", ""), StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            throw new BbaekkomException(ErrorCode.CHARACTER_IMAGE_STORAGE_FAILED);
        }
    }

    private String resolveContentType(String contentType) {
        if (contentType == null || contentType.isBlank()) {
            return DEFAULT_IMAGE_CONTENT_TYPE;
        }
        return contentType;
    }
}
