package com.samulnori.bbaekkom.domain.profile.service;

import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.common.util.OwnershipValidator;
import com.samulnori.bbaekkom.domain.character.service.DefaultCharacterCreateService;
import com.samulnori.bbaekkom.domain.profile.dto.request.CreateProfileRequest;
import com.samulnori.bbaekkom.domain.profile.dto.request.UpdateProfileRequest;
import com.samulnori.bbaekkom.domain.profile.dto.response.CreateProfileResponse;
import com.samulnori.bbaekkom.domain.profile.dto.response.ProfileResponse;
import com.samulnori.bbaekkom.domain.profile.dto.response.SelectProfileResponse;
import com.samulnori.bbaekkom.domain.profile.entity.Profile;
import com.samulnori.bbaekkom.domain.profile.repository.ProfileRepository;
import com.samulnori.bbaekkom.domain.report.service.DefaultWeeklyReportCreateService;
import com.samulnori.bbaekkom.domain.user.entity.User;
import com.samulnori.bbaekkom.domain.user.repository.UserRepository;
import java.util.List;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
@Slf4j
public class ProfileService {

    private final ProfileRepository profileRepository;
    private final UserRepository userRepository;
    private final OwnershipValidator ownershipValidator;
    private final DefaultCharacterCreateService defaultCharacterCreateService;
    private final DefaultWeeklyReportCreateService defaultWeeklyReportCreateService;

    /**
     * 특정 유저의 모든 프로필 목록을 조회합니다.
     */
    public List<ProfileResponse> getProfiles(Long userId) {
        return profileRepository.findAllByUserId(userId).stream()
                .map(ProfileResponse::from)
                .collect(Collectors.toList());
    }

    /**
     * 새로운 프로필을 생성합니다. (최대 4개 제한)
     */
    @Transactional
    public CreateProfileResponse createProfile(Long userId, CreateProfileRequest request) {
        long currentCount = profileRepository.countByUserId(userId);
        if (currentCount >= 4) {
            throw new BbaekkomException(ErrorCode.PROFILE_LIMIT_EXCEEDED);
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BbaekkomException(ErrorCode.USER_NOT_FOUND));

        Profile profile = Profile.create(
                user,
                request.getName(),
                request.getBirthDate(),
                request.getGender(),
                request.getDevelopmentLevel()
        );

        Profile savedProfile = profileRepository.save(profile);
        defaultCharacterCreateService.createDefaultCharacters(savedProfile);
        defaultWeeklyReportCreateService.createInitialWeeklyReport(savedProfile);
        return CreateProfileResponse.from(savedProfile);
    }

    /**
     * 프로필 상세 정보를 조회합니다.
     */
    public ProfileResponse getProfile(Long userId, Long profileId) {
        log.debug("[getProfile] Getting profile details: userId={}, profileId={}", userId, profileId);
        Profile profile = ownershipValidator.validateProfileOwner(profileId, userId);
        return ProfileResponse.from(profile);
    }

    /**
     * 프로필 정보를 수정합니다. (null이 아닌 필드만 수정)
     */
    @Transactional
    public ProfileResponse updateProfile(Long userId, Long profileId, UpdateProfileRequest request) {
        Profile profile = ownershipValidator.validateProfileOwner(profileId, userId);

        boolean isUpdated = profile.update(
                request.getName(),
                request.getBirthDate(),
                request.getGender(),
                request.getDevelopmentLevel()
        );

        if (!isUpdated) {
            throw new BbaekkomException(ErrorCode.NO_CHANGES_DETECTED);
        }

        return ProfileResponse.from(profile);
    }

    /**
     * 프로필을 삭제합니다.
     */
    @Transactional
    public void deleteProfile(Long userId, Long profileId) {
        Profile profile = ownershipValidator.validateProfileOwner(profileId, userId);
        profileRepository.delete(profile);
    }

    /**
     * 해당 프로필을 선택합니다. (수정 메소드와 합쳐도 되지만 멱등성이 없어서 분리)
     */
    @Transactional
    public SelectProfileResponse selectProfile(Long userId, Long profileId) {
        Profile profile = ownershipValidator.validateProfileOwner(profileId, userId);
        profile.select();
        return SelectProfileResponse.from(profile);
    }
}
